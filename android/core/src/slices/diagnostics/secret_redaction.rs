//! Removes tokens and passwords from a text before it is written.
const REDACTED_TEXT: &str = "[redacted]";
/// A name with one of these endings, followed by `=` or `:`, introduces a secret.
const SECRET_NAME_ENDINGS: [&str; 5] = ["token", "password", "secret", "verifier", "authorization"];
/// Words that stand between `Authorization:` and the secret itself.
const AUTHORIZATION_SCHEMES: [&str; 2] = ["bearer", "basic"];
const NAME_VALUE_SEPARATORS: [char; 2] = ['=', ':'];
const SIGNED_TOKEN_PREFIX: &str = "eyJ";
const MINIMUM_SIGNED_TOKEN_CHARS: usize = 16;
/// An unnamed run of this length that mixes letters and digits is treated as an opaque token.
const MINIMUM_OPAQUE_TOKEN_CHARS: usize = 40;

#[derive(Clone, Copy)]
enum Expectation {
    Nothing,
    /// A secret name was read; a separator has to follow before anything counts as its value.
    Separator,
    Value,
}

fn ends_a_piece(character: char) -> bool {
    character.is_whitespace() || "\"'&,;(){}[]<>".contains(character)
}

fn is_secret_name(text: &str) -> bool {
    let lowercase = text.to_ascii_lowercase();
    SECRET_NAME_ENDINGS.iter().any(|ending| lowercase.ends_with(ending))
}

fn is_authorization_scheme(text: &str) -> bool {
    AUTHORIZATION_SCHEMES
        .iter()
        .any(|scheme| text.eq_ignore_ascii_case(scheme))
}

/// Where the value starts when the piece holds `name=value` or `name:value` with a secret name.
fn secret_value_start(piece: &str) -> Option<usize> {
    piece
        .match_indices(NAME_VALUE_SEPARATORS)
        .find(|(position, _)| is_secret_name(&piece[..*position]))
        .map(|(position, separator)| position + separator.len())
}

/// Writes one piece and returns what the next one may be.
fn redact_piece(piece: &str, expectation: Expectation, output: &mut String) -> Expectation {
    let after_separator = match expectation {
        Expectation::Separator => piece.strip_prefix(NAME_VALUE_SEPARATORS),
        Expectation::Nothing | Expectation::Value => None,
    };
    let value_start = match (expectation, after_separator) {
        (Expectation::Value, _) => Some(0),
        (_, Some(rest)) => Some(piece.len() - rest.len()),
        _ => secret_value_start(piece),
    };
    let Some(value_start) = value_start else {
        output.push_str(piece);
        return if piece.eq_ignore_ascii_case(AUTHORIZATION_SCHEMES[0]) {
            Expectation::Value
        } else if is_secret_name(piece) {
            Expectation::Separator
        } else {
            Expectation::Nothing
        };
    };
    let (name_part, value) = piece.split_at(value_start);
    output.push_str(name_part);
    if value.is_empty() || is_authorization_scheme(value) {
        output.push_str(value);
        return Expectation::Value;
    }
    output.push_str(REDACTED_TEXT);
    Expectation::Nothing
}

fn redact_named_values(text: &str) -> String {
    let mut output = String::with_capacity(text.len());
    let mut expectation = Expectation::Nothing;
    for part in text.split_inclusive(ends_a_piece) {
        let piece = part.trim_end_matches(ends_a_piece);
        if !piece.is_empty() {
            expectation = redact_piece(piece, expectation, &mut output);
        }
        output.push_str(&part[piece.len()..]);
    }
    output
}

fn is_token_character(character: char) -> bool {
    character.is_ascii_alphanumeric() || "_-.".contains(character)
}

fn looks_like_token(run: &str) -> bool {
    let is_signed_token = run.starts_with(SIGNED_TOKEN_PREFIX) && run.len() >= MINIMUM_SIGNED_TOKEN_CHARS;
    let is_opaque_token = run.len() >= MINIMUM_OPAQUE_TOKEN_CHARS
        && run.contains(|character: char| character.is_ascii_digit())
        && run.contains(|character: char| character.is_ascii_alphabetic());
    is_signed_token || is_opaque_token
}

fn redact_unnamed_tokens(text: &str) -> String {
    let mut output = String::with_capacity(text.len());
    for part in text.split_inclusive(|character: char| !is_token_character(character)) {
        let run = part.trim_end_matches(|character: char| !is_token_character(character));
        output.push_str(if looks_like_token(run) { REDACTED_TEXT } else { run });
        output.push_str(&part[run.len()..]);
    }
    output
}

pub(super) fn redact_secrets(text: &str) -> String {
    redact_unnamed_tokens(&redact_named_values(text))
}
