//! Values that can only exist when they pass their rule, mirrored from the web's contract primitives.
use std::fmt;
use std::marker::PhantomData;
use std::num::NonZeroU64;

use rusqlite::ToSql;
use rusqlite::types::{FromSql, FromSqlError, FromSqlResult, ToSqlOutput, ValueRef};
use serde::{Deserialize, Serialize, Serializer};

pub type ReleaseNumber = NonZeroU64;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ContractViolation(pub &'static str);

impl fmt::Display for ContractViolation {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.0)
    }
}

/// A number inside `LOWEST..=HIGHEST`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(try_from = "u8")]
pub struct BoundedNumber<const LOWEST: u8, const HIGHEST: u8>(u8);

impl<const LOWEST: u8, const HIGHEST: u8> BoundedNumber<LOWEST, HIGHEST> {
    #[must_use]
    pub fn get(self) -> u8 {
        self.0
    }
}

impl<const LOWEST: u8, const HIGHEST: u8> TryFrom<u8> for BoundedNumber<LOWEST, HIGHEST> {
    type Error = ContractViolation;

    fn try_from(candidate: u8) -> Result<Self, Self::Error> {
        (LOWEST..=HIGHEST)
            .contains(&candidate)
            .then_some(Self(candidate))
            .ok_or(ContractViolation("number outside its range"))
    }
}

impl<const LOWEST: u8, const HIGHEST: u8> ToSql for BoundedNumber<LOWEST, HIGHEST> {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        Ok(ToSqlOutput::from(self.0))
    }
}

pub const PERCENT_SCALE_MAXIMUM: u8 = 100;
pub type PercentScore = BoundedNumber<0, PERCENT_SCALE_MAXIMUM>;

impl<const LOWEST: u8, const HIGHEST: u8> FromSql for BoundedNumber<LOWEST, HIGHEST> {
    fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
        Self::try_from(u8::column_result(value)?).map_err(unreadable_column)
    }
}

/// A stored value its type refuses.
pub(crate) fn unreadable_column(cause: impl std::error::Error + Send + Sync + 'static) -> FromSqlError {
    FromSqlError::Other(Box::new(cause))
}

pub trait TextRule {
    const VIOLATION: ContractViolation;
    fn is_satisfied_by(candidate: &str) -> bool;
}

/// A text that passed the rule `Rule`.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Deserialize)]
#[serde(try_from = "String", bound = "")]
pub struct RuledText<Rule: TextRule> {
    text: String,
    rule: PhantomData<Rule>,
}

impl<Rule: TextRule> RuledText<Rule> {
    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.text
    }
}

impl std::error::Error for ContractViolation {}

impl<Rule: TextRule> FromSql for RuledText<Rule> {
    fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
        Self::try_from(value.as_str()?.to_owned()).map_err(unreadable_column)
    }
}

impl<Rule: TextRule> TryFrom<String> for RuledText<Rule> {
    type Error = ContractViolation;

    fn try_from(text: String) -> Result<Self, Self::Error> {
        if Rule::is_satisfied_by(&text) {
            Ok(Self {
                text,
                rule: PhantomData,
            })
        } else {
            Err(Rule::VIOLATION)
        }
    }
}

impl<Rule: TextRule> Serialize for RuledText<Rule> {
    fn serialize<Target: Serializer>(&self, target: Target) -> Result<Target::Ok, Target::Error> {
        target.serialize_str(&self.text)
    }
}

impl<Rule: TextRule> ToSql for RuledText<Rule> {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        Ok(ToSqlOutput::from(self.as_str()))
    }
}

macro_rules! text_rule {
    ($alias:ident, $rule:ident, $violation:literal, $is_satisfied:expr) => {
        #[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
        pub struct $rule;

        impl TextRule for $rule {
            const VIOLATION: ContractViolation = ContractViolation($violation);

            fn is_satisfied_by(candidate: &str) -> bool {
                let check: fn(&str) -> bool = $is_satisfied;
                check(candidate)
            }
        }

        pub type $alias = RuledText<$rule>;
    };
}

const HTTPS_PREFIX: &str = "https://";
const COUNTRY_CODE_LENGTH: usize = 2;
const SHA256_HEX_LENGTH: usize = 64;
const RELEASE_LABEL_PART_LENGTHS: [usize; 5] = [4, 2, 2, 2, 2];
const RELEASE_LABEL_SEPARATOR: char = '.';

text_rule!(NonEmptyText, NonEmptyRule, "empty text", |candidate| !candidate
    .is_empty());
text_rule!(HttpsUrl, HttpsUrlRule, "not an https address", |candidate| {
    candidate
        .strip_prefix(HTTPS_PREFIX)
        .is_some_and(|rest| !rest.is_empty() && !rest.contains(char::is_whitespace))
});
text_rule!(
    CountryCode,
    CountryCodeRule,
    "not a two-letter country code",
    |candidate| { candidate.len() == COUNTRY_CODE_LENGTH && candidate.bytes().all(|byte| byte.is_ascii_uppercase()) }
);
text_rule!(Sha256Hex, Sha256HexRule, "not a lowercase SHA-256", |candidate| {
    candidate.len() == SHA256_HEX_LENGTH && candidate.bytes().all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
});
text_rule!(
    ReleaseLabel,
    ReleaseLabelRule,
    "not a YYYY.MM.DD.HH.mm label",
    |candidate| {
        candidate
            .split(RELEASE_LABEL_SEPARATOR)
            .map(|part| part.bytes().all(|byte| byte.is_ascii_digit()).then_some(part.len()))
            .eq(RELEASE_LABEL_PART_LENGTHS.map(Some))
    }
);

/// A list with at least one item.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(try_from = "Vec<Item>", bound = "Item: Deserialize<'de>")]
pub struct NonEmptyList<Item>(Vec<Item>);

impl<Item> NonEmptyList<Item> {
    #[must_use]
    pub fn as_slice(&self) -> &[Item] {
        &self.0
    }
}

impl<Item> TryFrom<Vec<Item>> for NonEmptyList<Item> {
    type Error = ContractViolation;

    fn try_from(items: Vec<Item>) -> Result<Self, Self::Error> {
        if items.is_empty() {
            Err(ContractViolation("empty list"))
        } else {
            Ok(Self(items))
        }
    }
}
