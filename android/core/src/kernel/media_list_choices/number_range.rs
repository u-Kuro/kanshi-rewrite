//! Inside or outside two edges, or one comparison against one edge, as `number_range_schema.ts`.
//! The two edges of a span match unless the span is exclusive.
use serde::{Deserialize, Serialize};

wire_enum!(NumberSpanMode { Inside = "inside", Outside = "outside" });
wire_enum!(NumberBoundMode {
    GreaterThan = "greater_than",
    LessThan = "less_than",
    GreaterOrEqual = "greater_or_equal",
    LessOrEqual = "less_or_equal",
});

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(try_from = "UncheckedNumberSpan")]
pub struct NumberSpan {
    mode: NumberSpanMode,
    lower_edge: f64,
    upper_edge: f64,
    is_exclusive: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct UncheckedNumberSpan {
    mode: NumberSpanMode,
    lower_edge: f64,
    upper_edge: f64,
    is_exclusive: bool,
}

impl TryFrom<UncheckedNumberSpan> for NumberSpan {
    type Error = &'static str;

    /// Refuses an edge that is not finite or a lower edge above the upper one.
    fn try_from(unchecked: UncheckedNumberSpan) -> Result<Self, Self::Error> {
        let UncheckedNumberSpan {
            mode,
            lower_edge,
            upper_edge,
            is_exclusive,
        } = unchecked;
        (lower_edge.is_finite() && upper_edge.is_finite() && lower_edge <= upper_edge)
            .then_some(Self {
                mode,
                lower_edge,
                upper_edge,
                is_exclusive,
            })
            .ok_or("not a usable number span")
    }
}

impl NumberSpan {
    #[must_use]
    pub fn mode(self) -> NumberSpanMode {
        self.mode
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
    pub fn is_exclusive(self) -> bool {
        self.is_exclusive
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(try_from = "UncheckedNumberBound")]
pub struct NumberBound {
    mode: NumberBoundMode,
    edge: f64,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct UncheckedNumberBound {
    mode: NumberBoundMode,
    edge: f64,
}

impl TryFrom<UncheckedNumberBound> for NumberBound {
    type Error = &'static str;

    fn try_from(unchecked: UncheckedNumberBound) -> Result<Self, Self::Error> {
        let UncheckedNumberBound { mode, edge } = unchecked;
        edge.is_finite()
            .then_some(Self { mode, edge })
            .ok_or("not a usable number bound")
    }
}

impl NumberBound {
    #[must_use]
    pub fn mode(self) -> NumberBoundMode {
        self.mode
    }

    #[must_use]
    pub fn edge(self) -> f64 {
        self.edge
    }
}

/// The mode names are distinct, so exactly one variant reads any stored range.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum NumberRange {
    Span(NumberSpan),
    Bound(NumberBound),
}
