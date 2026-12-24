//! Splits one contracts/anilist `.graphql` document into the ladder the pipeline tries in order.
use std::fmt;
use std::num::NonZeroU32;

use super::request_pipeline::{QueryVariant, VariantLabel};
use crate::kernel::contracts::NonEmptyList;

const QUERY_REVISION_PREFIX: &str = "# query_revision: ";
const VARIANT_MARKER_PREFIX: &str = "# variant: ";

impl VariantLabel {
    #[must_use]
    pub const fn document_name(self) -> &'static str {
        match self {
            Self::CurrentNames => "current_names",
            Self::PreviousNames => "previous_names",
            Self::Essential => "essential",
        }
    }
}

pub struct QueryDocument {
    pub query_revision: NonZeroU32,
    pub variant_ladder: NonEmptyList<QueryVariant>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum QueryDocumentError {
    MissingRevision,
    UnknownVariant(String),
    DuplicateVariant(String),
    MissingVariant(&'static str),
    NoAcceptedVariant,
}

impl fmt::Display for QueryDocumentError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::MissingRevision => formatter.write_str("the query document must start with a query_revision line"),
            Self::UnknownVariant(name) => write!(formatter, "the query document has an unknown variant: {name}"),
            Self::DuplicateVariant(name) => write!(formatter, "the query document has a variant twice: {name}"),
            Self::MissingVariant(name) => write!(formatter, "the query document has no text for the variant: {name}"),
            Self::NoAcceptedVariant => formatter.write_str("no variant was asked for"),
        }
    }
}

impl std::error::Error for QueryDocumentError {}

fn read_query_revision(revision_line: &str) -> Option<NonZeroU32> {
    let digits = revision_line.strip_prefix(QUERY_REVISION_PREFIX)?;
    let is_plain_number = !digits.starts_with('0') && digits.bytes().all(|byte| byte.is_ascii_digit());
    digits.parse().ok().filter(|_| is_plain_number)
}

fn marked_variant(line: &str) -> Option<&str> {
    line.strip_prefix(VARIANT_MARKER_PREFIX)
        .filter(|name| !name.is_empty() && name.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'_'))
}

fn split_variant_sections<'text>(
    body_lines: impl Iterator<Item = &'text str>,
) -> Result<Vec<(&'text str, Vec<&'text str>)>, QueryDocumentError> {
    let mut sections: Vec<(&str, Vec<&str>)> = Vec::new();
    for line in body_lines {
        if let Some(name) = marked_variant(line) {
            if sections.iter().any(|(known_name, _)| *known_name == name) {
                return Err(QueryDocumentError::DuplicateVariant(name.to_owned()));
            }
            sections.push((name, Vec::new()));
        } else if let Some((_, section_lines)) = sections.last_mut() {
            section_lines.push(line);
        }
    }
    Ok(sections)
}

/// # Errors
/// When the document has no revision, or its variants are not exactly usable for `accepted_labels`.
pub fn read_query_document(
    document_text: &str,
    accepted_labels: &[VariantLabel],
) -> Result<QueryDocument, QueryDocumentError> {
    let mut lines = document_text.lines();
    let revision_line = lines.next().unwrap_or_default();
    let query_revision = read_query_revision(revision_line).ok_or(QueryDocumentError::MissingRevision)?;
    let sections = split_variant_sections(lines)?;
    if let Some((unknown_name, _)) = sections
        .iter()
        .find(|(name, _)| !accepted_labels.iter().any(|label| label.document_name() == *name))
    {
        return Err(QueryDocumentError::UnknownVariant((*unknown_name).to_owned()));
    }
    let variants = accepted_labels
        .iter()
        .map(|&label| {
            let section_text = sections
                .iter()
                .find(|(name, _)| *name == label.document_name())
                .map(|(_, section_lines)| section_lines.join("\n"))
                .unwrap_or_default();
            let section_text = section_text.trim();
            if section_text.is_empty() {
                return Err(QueryDocumentError::MissingVariant(label.document_name()));
            }
            Ok(QueryVariant {
                label,
                query_text: format!("{revision_line}\n{section_text}"),
            })
        })
        .collect::<Result<Vec<_>, _>>()?;
    let variant_ladder = NonEmptyList::try_from(variants).map_err(|_| QueryDocumentError::NoAcceptedVariant)?;
    Ok(QueryDocument {
        query_revision,
        variant_ladder,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const LADDER: &[VariantLabel] = &[VariantLabel::CurrentNames, VariantLabel::Essential];

    fn failure(document_text: &str) -> Option<QueryDocumentError> {
        read_query_document(document_text, LADDER).err()
    }

    #[test]
    fn refuses_malformed_documents() {
        let revision = "# query_revision: 2\n";
        assert_eq!(failure("query A"), Some(QueryDocumentError::MissingRevision));
        assert_eq!(
            failure(&format!("{revision}# variant: other\nq")),
            Some(QueryDocumentError::UnknownVariant("other".to_owned()))
        );
        assert_eq!(
            failure(&format!("{revision}# variant: essential\na\n# variant: essential\nb")),
            Some(QueryDocumentError::DuplicateVariant("essential".to_owned()))
        );
        assert_eq!(
            failure(&format!("{revision}# variant: current_names\nq")),
            Some(QueryDocumentError::MissingVariant("essential"))
        );
    }

    #[test]
    fn heads_every_variant_with_the_revision() {
        let text = "# query_revision: 2\r\n# variant: current_names\r\nquery A\r\n# variant: essential\r\nquery B\r\n";
        let document = read_query_document(text, LADDER).unwrap();
        assert_eq!(document.query_revision.get(), 2);
        let texts: Vec<_> = document
            .variant_ladder
            .as_slice()
            .iter()
            .map(|variant| variant.query_text.as_str())
            .collect();
        assert_eq!(texts, ["# query_revision: 2\nquery A", "# query_revision: 2\nquery B"]);
    }
}
