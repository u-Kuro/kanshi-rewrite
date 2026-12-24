use crate::category_exports::{CategoryHiddenMode, CategoryRefusal};
use crate::core_facade::KanshiCore;
use crate::facade_error::FacadeError;
use crate::test_support::ScratchDirectory;

const SOURCE_CATEGORY: &str = "source";
const COPY_CATEGORY: &str = "copy";
const HIDDEN_MEDIA_ID: u32 = 7;

#[test]
fn copies_a_category_and_refuses_a_taken_id() {
    let scratch = ScratchDirectory::new("categories");
    let core = KanshiCore::open(scratch.file("store.db")).unwrap();
    let source_id = || SOURCE_CATEGORY.to_owned();
    let copy_id = || COPY_CATEGORY.to_owned();
    core.add_category(source_id(), source_id()).unwrap();
    core.hide_media_in_category(source_id(), HIDDEN_MEDIA_ID).unwrap();
    core.set_category_hidden_media_mode(source_id(), CategoryHiddenMode::ShowAll)
        .unwrap();
    core.copy_category(source_id(), copy_id(), copy_id()).unwrap();
    let copy = core.read_category_list().unwrap().pop().unwrap();
    assert_eq!(copy.category_id, COPY_CATEGORY);
    assert_eq!(copy.hidden_media_ids, [HIDDEN_MEDIA_ID]);
    assert_eq!(copy.hidden_media_mode, CategoryHiddenMode::ShowAll);
    assert!(matches!(
        core.add_category(copy_id(), copy_id()),
        Err(FacadeError::CategoryRefused {
            refusal: CategoryRefusal::DuplicateCategory
        })
    ));
}
