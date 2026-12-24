//! One condition per kind of filter widget. A default condition is off and passes every entry.
use serde::{Deserialize, Serialize};

use super::number_range::NumberRange;
use crate::kernel::contracts::NonEmptyText;

wire_enum!(SetKind { Set = "set" });
wire_enum!(NumberKind { Number = "number_range" });
wire_enum!(SwitchKind { Switch = "switch" });
wire_enum!(TextKind { Text = "text" });
wire_enum!(SetAction { Include = "include", Exclude = "exclude" });
wire_enum!(SetMode { Any = "any", All = "all" });
wire_enum!(SwitchState { Any = "any", Yes = "yes", No = "no" });

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SetCondition {
    condition_kind: SetKind,
    pub action: SetAction,
    pub mode: SetMode,
    pub values: Vec<NonEmptyText>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct NumberCondition {
    condition_kind: NumberKind,
    #[serde(deserialize_with = "Option::deserialize")]
    pub range: Option<NumberRange>,
    pub include_missing: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SwitchCondition {
    condition_kind: SwitchKind,
    pub state: SwitchState,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TextCondition {
    condition_kind: TextKind,
    pub needle: String,
}
