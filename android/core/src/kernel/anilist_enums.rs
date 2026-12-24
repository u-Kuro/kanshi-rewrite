//! AniList enum texts. UNRECOGNIZED stands for a text AniList added later, so one new text never loses a record.
use crate::kernel::storage::stored_enum;

macro_rules! anilist_enum {
    ($name:ident { $($variant:ident = $wire_name:literal),+ $(,)? }) => {
        anilist_enum!(@define $name { $($variant = $wire_name,)+ Unrecognized = "UNRECOGNIZED" });
    };
    (@define $name:ident { $($variant:ident = $wire_name:literal),+ }) => {
        stored_enum!($name { $($variant = $wire_name),+ });
    };
}

anilist_enum!(MediaType { Anime = "ANIME", Manga = "MANGA" });
anilist_enum!(MediaFormat { Tv = "TV", TvShort = "TV_SHORT", Movie = "MOVIE", Special = "SPECIAL", Ova = "OVA", Ona = "ONA", Music = "MUSIC", Manga = "MANGA", Novel = "NOVEL", OneShot = "ONE_SHOT" });
anilist_enum!(MediaReleaseStatus { Finished = "FINISHED", Releasing = "RELEASING", NotYetReleased = "NOT_YET_RELEASED", Cancelled = "CANCELLED", Hiatus = "HIATUS" });
anilist_enum!(MediaSource { Original = "ORIGINAL", Manga = "MANGA", LightNovel = "LIGHT_NOVEL", VisualNovel = "VISUAL_NOVEL", VideoGame = "VIDEO_GAME", Other = "OTHER", Novel = "NOVEL", Doujinshi = "DOUJINSHI", Anime = "ANIME", WebNovel = "WEB_NOVEL", LiveAction = "LIVE_ACTION", Game = "GAME", Comic = "COMIC", MultimediaProject = "MULTIMEDIA_PROJECT", PictureBook = "PICTURE_BOOK" });
anilist_enum!(MediaSeason { Winter = "WINTER", Spring = "SPRING", Summer = "SUMMER", Fall = "FALL" });
anilist_enum!(MediaRelationType { Adaptation = "ADAPTATION", Prequel = "PREQUEL", Sequel = "SEQUEL", Parent = "PARENT", SideStory = "SIDE_STORY", Character = "CHARACTER", Summary = "SUMMARY", Alternative = "ALTERNATIVE", SpinOff = "SPIN_OFF", Other = "OTHER", Source = "SOURCE", Compilation = "COMPILATION", Contains = "CONTAINS", SameUniverse = "SAME_UNIVERSE" });

anilist_enum!(@define TrailerSite { Youtube = "youtube", Dailymotion = "dailymotion" });
