//! One custom dislike (`custom_dislike_record.ts`). It exists only with a condition of its field's kind.
use crate::kernel::contracts::ContractViolation;
use serde::{Deserialize, Serialize};

use super::custom_dislike_field::{ConditionKind, CustomDislikeField};
use crate::kernel::media_list_choices::{NumberCondition, SetCondition, SwitchCondition};
use crate::kernel::storage::stored_enum;

stored_enum!(DislikeStrength { Strong = "strong", Mild = "mild" });

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum DislikeCondition {
    Set(SetCondition),
    Number(NumberCondition),
    Switch(SwitchCondition),
}

impl DislikeCondition {
    #[must_use]
    pub fn kind(&self) -> ConditionKind {
        match self {
            Self::Set(_) => ConditionKind::Set,
            Self::Number(_) => ConditionKind::Number,
            Self::Switch(_) => ConditionKind::Switch,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(try_from = "CustomDislikeShape", into = "CustomDislikeShape")]
pub struct CustomDislikeRecord {
    field: CustomDislikeField,
    strength: DislikeStrength,
    condition: DislikeCondition,
}

impl CustomDislikeRecord {
    /// `None` when the condition's kind does not belong to the field.
    #[must_use]
    pub fn new(field: CustomDislikeField, strength: DislikeStrength, condition: DislikeCondition) -> Option<Self> {
        (field.condition_kind() == condition.kind()).then_some(Self {
            field,
            strength,
            condition,
        })
    }

    #[must_use]
    pub fn field(&self) -> CustomDislikeField {
        self.field
    }

    #[must_use]
    pub fn strength(&self) -> DislikeStrength {
        self.strength
    }

    #[must_use]
    pub fn condition(&self) -> &DislikeCondition {
        &self.condition
    }
}

/// The record as a backup holds it, before the condition kind is checked against the field.
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct CustomDislikeShape {
    field_name: CustomDislikeField,
    strength: DislikeStrength,
    condition: DislikeCondition,
}

impl TryFrom<CustomDislikeShape> for CustomDislikeRecord {
    type Error = ContractViolation;

    fn try_from(shape: CustomDislikeShape) -> Result<Self, Self::Error> {
        Self::new(shape.field_name, shape.strength, shape.condition)
            .ok_or(ContractViolation("the condition kind does not belong to the field"))
    }
}

impl From<CustomDislikeRecord> for CustomDislikeShape {
    fn from(record: CustomDislikeRecord) -> Self {
        Self {
            field_name: record.field,
            strength: record.strength,
            condition: record.condition,
        }
    }
}
