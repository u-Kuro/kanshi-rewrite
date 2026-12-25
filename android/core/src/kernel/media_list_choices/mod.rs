//! The filters and the sort a user picks, in the shape the web app stores (`media_list_choices`).

/// An enum of stored texts. The first variant is the default.
macro_rules! wire_enum {
    ($name:ident { $first:ident = $first_wire:literal $(, $variant:ident = $wire:literal)* $(,)? }) => {
        #[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
        pub enum $name {
            #[default]
            #[serde(rename = $first_wire)]
            $first,
            $(#[serde(rename = $wire)] $variant,)*
        }
    };
}

mod filter_condition;
mod media_filter_record;
mod media_sort_choice;
mod number_range;

pub use filter_condition::{
    NumberCondition, SetAction, SetCondition, SetMode, SwitchCondition, SwitchState, TextCondition,
};
pub use media_filter_record::{MediaFilterRecord, StudioRole};
pub use media_sort_choice::{MediaSortChoice, SortDirection, SortKey};
pub use number_range::{NumberBound, NumberBoundMode, NumberRange, NumberSpan, NumberSpanMode};
