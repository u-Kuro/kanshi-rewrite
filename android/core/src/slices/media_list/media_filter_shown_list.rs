//! The Shown List filter fed by the custom dislikes, as `media_filter_shown_list.ts` does for the web (D139).
use super::media_filter_clause::{Conditions, SqlFragment};
use super::media_filter_constants::{SHOWN_LIST_NON_CUSTOM_DISLIKED, SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED};
use super::media_filter_context::MediaFilterContext;
use super::media_filter_facets::media_filter_condition;
use crate::kernel::media_list_choices::{MediaFilterRecord, SetAction, SetCondition, SwitchState};
use crate::slices::custom_dislikes::{CustomDislikeField, CustomDislikeRecord, DislikeCondition, DislikeStrength};

/// A filter record that holds only the condition of one dislike: the field names of the two records are the same.
fn dislike_filter(dislike: &CustomDislikeRecord) -> serde_json::Result<MediaFilterRecord> {
    let mut record = serde_json::to_value(MediaFilterRecord::default())?;
    record[CustomDislikeField::WIRE_NAMES[dislike.field() as usize]] = serde_json::to_value(dislike.condition())?;
    serde_json::from_value(record)
}

/// A dislike whose condition is off marks nothing (an off condition would pass every media).
fn is_active(condition: &DislikeCondition) -> bool {
    match condition {
        DislikeCondition::Set(set) => !set.values.is_empty(),
        DislikeCondition::Number(number) => number.range.is_some(),
        DislikeCondition::Switch(switch) => switch.state != SwitchState::Any,
    }
}

/// One condition per active dislike of this strength: it holds for the media that the dislike marks.
fn marks_of_strength(
    dislikes: &[CustomDislikeRecord],
    strength: DislikeStrength,
    context: &MediaFilterContext,
) -> rusqlite::Result<Vec<SqlFragment>> {
    dislikes
        .iter()
        .filter(|dislike| dislike.strength() == strength && is_active(dislike.condition()))
        .map(|dislike| {
            let filters =
                dislike_filter(dislike).map_err(|error| rusqlite::Error::ToSqlConversionFailure(error.into()))?;
            Ok(media_filter_condition(&filters, context))
        })
        .collect()
}

/// Selects `value` for a media that no mark holds for. No mark is ever `NULL`, so `NOT` is safe.
fn unmarked(value: &str, marks: Vec<SqlFragment>) -> SqlFragment {
    let mut texts = Vec::new();
    let mut parameters = Vec::new();
    for mark in marks {
        texts.push(format!("({})", mark.text));
        parameters.extend(mark.parameters);
    }
    let any_mark = if texts.is_empty() {
        "0".to_owned()
    } else {
        texts.join(" OR ")
    };
    SqlFragment {
        text: format!("SELECT '{value}' WHERE NOT ({any_mark})"),
        parameters,
    }
}

/// # Errors
/// A dislike does not turn into a filter.
pub(super) fn require_shown_list(
    conditions: &mut Conditions,
    shown_list: &SetCondition,
    dislikes: &[CustomDislikeRecord],
    context: &MediaFilterContext,
) -> rusqlite::Result<()> {
    if shown_list.values.is_empty() {
        return Ok(());
    }
    let strong = marks_of_strength(dislikes, DislikeStrength::Strong, context)?;
    let mild = marks_of_strength(dislikes, DislikeStrength::Mild, context)?;
    let mut chosen = shown_list.clone();
    // Excluding a value that every media carries would hide the whole list, so that choice is skipped (D146).
    if chosen.action == SetAction::Exclude {
        chosen.values.retain(|value| {
            let is_carried_by_all = (strong.is_empty() && value.as_str() == SHOWN_LIST_NON_CUSTOM_DISLIKED)
                || (mild.is_empty() && value.as_str() == SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED);
            !is_carried_by_all
        });
    }
    let strong_value = unmarked(SHOWN_LIST_NON_CUSTOM_DISLIKED, strong);
    let mild_value = unmarked(SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED, mild);
    let mut parameters = strong_value.parameters;
    parameters.extend(mild_value.parameters);
    conditions.require_set(
        &chosen,
        SqlFragment {
            text: format!("{} UNION ALL {}", strong_value.text, mild_value.text),
            parameters,
        },
    );
    Ok(())
}
