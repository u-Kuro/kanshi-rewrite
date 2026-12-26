//! One SQL template per kind of filter, with the pass rules of `filter_condition_match.ts`.
//! Every value the user chose is a bound parameter, never part of the text.
use crate::kernel::anilist_enums::MediaType;
use crate::kernel::storage::StoredName;
use rusqlite::types::Value;

use crate::kernel::contracts::NonEmptyText;
use crate::kernel::media_list_choices::{
    NumberBound, NumberBoundMode, NumberCondition, NumberRange, NumberSpan, NumberSpanMode, SetAction, SetCondition,
    SetMode, SwitchCondition, SwitchState,
};

/// One piece of SQL and the values of its `?` marks, in the order of the marks.
#[derive(Debug, Default)]
pub struct SqlFragment {
    pub text: String,
    pub parameters: Vec<Value>,
}

impl SqlFragment {
    pub(super) fn plain(text: impl Into<String>) -> Self {
        Self {
            text: text.into(),
            parameters: Vec::new(),
        }
    }
}

const SQL_ABOVE: &str = ">";
const SQL_BELOW: &str = "<";
const SQL_AT_LEAST: &str = ">=";
const SQL_AT_MOST: &str = "<=";

fn number_span_test(span: NumberSpan, number: &str) -> SqlFragment {
    let (lower_comparison, joiner, upper_comparison) = match (span.mode(), span.is_exclusive()) {
        (NumberSpanMode::Inside, false) => (SQL_AT_LEAST, "AND", SQL_AT_MOST),
        (NumberSpanMode::Inside, true) => (SQL_ABOVE, "AND", SQL_BELOW),
        (NumberSpanMode::Outside, false) => (SQL_AT_MOST, "OR", SQL_AT_LEAST),
        (NumberSpanMode::Outside, true) => (SQL_BELOW, "OR", SQL_ABOVE),
    };
    SqlFragment {
        text: format!("{number} {lower_comparison} ? {joiner} {number} {upper_comparison} ?"),
        parameters: vec![Value::Real(span.lower_edge()), Value::Real(span.upper_edge())],
    }
}

fn number_bound_test(bound: NumberBound, number: &str) -> SqlFragment {
    let comparison = match bound.mode() {
        NumberBoundMode::GreaterThan => SQL_ABOVE,
        NumberBoundMode::LessThan => SQL_BELOW,
        NumberBoundMode::GreaterOrEqual => SQL_AT_LEAST,
        NumberBoundMode::LessOrEqual => SQL_AT_MOST,
    };
    SqlFragment {
        text: format!("{number} {comparison} ?"),
        parameters: vec![Value::Real(bound.edge())],
    }
}

/// The test of a number against the chosen range. `None` when no range is chosen.
pub(super) fn number_test(condition: &NumberCondition, number: &str) -> Option<SqlFragment> {
    let SqlFragment { text, parameters } = match condition.range? {
        NumberRange::Span(span) => number_span_test(span, number),
        NumberRange::Bound(bound) => number_bound_test(bound, number),
    };
    let missing = u8::from(condition.include_missing);
    Some(SqlFragment {
        text: format!("CASE WHEN {number} IS NULL THEN {missing} ELSE {text} END"),
        parameters,
    })
}

/// The conditions that all have to hold.
/// The test of one set condition; an empty one tests nothing.
pub(super) fn set_test(condition: &SetCondition, entry_values: SqlFragment) -> Option<SqlFragment> {
    if condition.values.is_empty() {
        return None;
    }
    let test = match (condition.action, condition.mode) {
        (SetAction::Exclude, _) => "= 0".to_owned(),
        (SetAction::Include, SetMode::Any) => "> 0".to_owned(),
        (SetAction::Include, SetMode::All) => format!("= {}", condition.values.len()),
    };
    let chosen: Vec<&str> = condition.values.iter().map(NonEmptyText::as_str).collect();
    let mut parameters = vec![Value::Text(serde_json::Value::from(chosen).to_string())];
    parameters.extend(entry_values.parameters);
    let values = entry_values.text;
    Some(SqlFragment {
        text: format!("(SELECT count(*) FROM json_each(?) AS chosen WHERE chosen.value IN ({values})) {test}"),
        parameters,
    })
}

#[derive(Default)]
pub(super) struct Conditions {
    texts: Vec<String>,
    parameters: Vec<Value>,
}

impl Conditions {
    pub(super) fn require(&mut self, fragment: SqlFragment) {
        self.texts.push(format!("({})", fragment.text));
        self.parameters.extend(fragment.parameters);
    }

    /// `entry_values` selects the values one media has, none when it has no value. Include needs one chosen value
    /// among them (all of them in mode all), exclude needs none.
    pub(super) fn require_set(&mut self, condition: &SetCondition, entry_values: SqlFragment) {
        if let Some(test) = set_test(condition, entry_values) {
            self.require(test);
        }
    }

    /// At least one of the tests must hold; no test requires nothing.
    pub(super) fn require_any(&mut self, alternatives: Vec<SqlFragment>) {
        if alternatives.is_empty() {
            return;
        }
        let (texts, parameters): (Vec<String>, Vec<Vec<Value>>) = alternatives
            .into_iter()
            .map(|test| (format!("({})", test.text), test.parameters))
            .unzip();
        self.require(SqlFragment {
            text: texts.join(" OR "),
            parameters: parameters.concat(),
        });
    }

    pub(super) fn require_number(&mut self, condition: &NumberCondition, number: &str) {
        if let Some(test) = number_test(condition, number) {
            self.require(test);
        }
    }

    /// As `require_number`, for a number that titles of `never_on` cannot have: they pass the condition.
    pub(super) fn require_number_unless(&mut self, condition: &NumberCondition, number: &str, never_on: MediaType) {
        if let Some(mut test) = number_test(condition, number) {
            test.text = format!("e.media_type = '{}' OR ({})", never_on.wire_name(), test.text);
            self.require(test);
        }
    }

    /// A missing flag matches neither yes nor no.
    pub(super) fn require_switch(&mut self, condition: &SwitchCondition, flag: impl FnOnce() -> SqlFragment) {
        let wanted = match condition.state {
            SwitchState::Any => return,
            SwitchState::Yes => 1,
            SwitchState::No => 0,
        };
        let mut tested = flag();
        tested.text = format!("({}) IS {wanted}", tested.text);
        self.require(tested);
    }

    pub(super) fn all(self) -> SqlFragment {
        let text = if self.texts.is_empty() {
            "1".to_owned()
        } else {
            self.texts.join(" AND ")
        };
        SqlFragment {
            text,
            parameters: self.parameters,
        }
    }
}
