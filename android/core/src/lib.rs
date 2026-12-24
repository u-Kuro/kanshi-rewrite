//! The Rust core of the Android app: vertical slices over a small shared kernel. No Android API in here.
pub mod database;
pub mod kernel;
pub mod slices;

#[cfg(test)]
mod test_support;
