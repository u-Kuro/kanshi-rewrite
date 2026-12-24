//! One SQL template per kind of filter, with the pass rules of `filter_condition_match.ts`.
//! Every value the user chose is a bound parameter, never part of the text.
use rusqlite::types::Value;

use crate::kernel::contracts::NonEmptyText;
use crate::kernel::media_list_choices::{
    NumberCondition, NumberRangeMode, SetAction, SetCondition, SetMode, SwitchCondition, SwitchState,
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

/// The test of a number against the chosen range. `None` when no range is chosen.
pub(super) fn number_test(condition: &NumberCondition, number: &str) -> Option<SqlFragment> {
    let range = condition.range?;
    let negation = match range.mode() {
        NumberRangeMode::Inside => "",
        NumberRangeMode::Outside => "NOT ",
    };
    let missing = u8::from(condition.include_missing);
    Some(SqlFragment {
        text: format!("CASE WHEN {number} IS NULL THEN {missing} ELSE {number} {negation}BETWEEN ? AND ? END"),
        parameters: vec![Value::Real(range.lower_edge()), Value::Real(range.upper_edge())],
    })
}

/// The conditions that all have to hold.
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
        if condition.values.is_empty() {
            return;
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
        self.require(SqlFragment {
            text: format!("(SELECT count(*) FROM json_each(?) AS chosen WHERE chosen.value IN ({values})) {test}"),
            parameters,
        });
    }

    pub(super) fn require_number(&mut self, condition: &NumberCondition, number: &str) {
        if let Some(test) = number_test(condition, number) {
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
