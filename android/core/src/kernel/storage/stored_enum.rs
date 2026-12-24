//! An enum kept as text, in a column and in JSON: the texts are listed once.

/// The text a stored enum value is kept as, for the SQL that has to name one.
pub trait StoredName: Copy {
    fn wire_name(self) -> &'static str;
}

macro_rules! stored_enum {
    ($(#[$enum_attribute:meta])* $name:ident { $($(#[$attribute:meta])* $variant:ident = $wire_name:literal),+ $(,)? }) => {
        $(#[$enum_attribute])*
        #[derive(Debug, Clone, Copy, PartialEq, Eq, ::serde::Deserialize, ::serde::Serialize)]
        pub enum $name {
            $($(#[$attribute])* #[serde(rename = $wire_name)] $variant,)+
        }

        impl $name {
            /// Every variant, in the order they are listed.
            pub const ALL: &'static [Self] = &[$(Self::$variant),+];
            /// Every text this enum has, in the order of the variants.
            pub const WIRE_NAMES: &'static [&'static str] = &[$($wire_name),+];
        }

        impl $crate::kernel::storage::StoredName for $name {
            fn wire_name(self) -> &'static str {
                Self::WIRE_NAMES[self as usize]
            }
        }

        impl ::rusqlite::ToSql for $name {
            fn to_sql(&self) -> ::rusqlite::Result<::rusqlite::types::ToSqlOutput<'_>> {
                Ok(::rusqlite::types::ToSqlOutput::from(Self::WIRE_NAMES[*self as usize]))
            }
        }

        impl ::rusqlite::types::FromSql for $name {
            fn column_result(value: ::rusqlite::types::ValueRef<'_>) -> ::rusqlite::types::FromSqlResult<Self> {
                let text = value.as_str()?;
                Self::ALL
                    .iter()
                    .copied()
                    .find(|variant| Self::WIRE_NAMES[*variant as usize] == text)
                    .ok_or(::rusqlite::types::FromSqlError::InvalidType)
            }
        }
    };
}

pub(crate) use stored_enum;
