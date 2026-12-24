//! A range with both ends included, matching inside or outside of it.
use serde::{Deserialize, Serialize};

wire_enum!(NumberRangeMode { Inside = "inside", Outside = "outside" });

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(try_from = "UncheckedNumberRange")]
pub struct NumberRange {
    lower_edge: f64,
    upper_edge: f64,
    mode: NumberRangeMode,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct UncheckedNumberRange {
    lower_edge: f64,
    upper_edge: f64,
    mode: NumberRangeMode,
}

impl NumberRange {
    /// `None` for an edge that is not finite or a lower edge above the upper one.
    #[must_use]
    pub fn new(lower_edge: f64, upper_edge: f64, mode: NumberRangeMode) -> Option<Self> {
        (lower_edge.is_finite() && upper_edge.is_finite() && lower_edge <= upper_edge).then_some(Self {
            lower_edge,
            upper_edge,
            mode,
        })
    }

    #[must_use]
    pub fn lower_edge(self) -> f64 {
        self.lower_edge
    }

    #[must_use]
    pub fn upper_edge(self) -> f64 {
        self.upper_edge
    }

    #[must_use]
    pub fn mode(self) -> NumberRangeMode {
        self.mode
    }
}

impl TryFrom<UncheckedNumberRange> for NumberRange {
    type Error = &'static str;

    fn try_from(unchecked: UncheckedNumberRange) -> Result<Self, Self::Error> {
        Self::new(unchecked.lower_edge, unchecked.upper_edge, unchecked.mode).ok_or("not a usable number range")
    }
}
