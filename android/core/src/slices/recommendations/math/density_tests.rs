//! The golden numbers of the web density tests, which come from the old reference code.
use super::density_valleys::density_valleys;
use super::gaussian_kde::{GRID_POINT_COUNT, UnusableSpread, gaussian_kde};
use super::kdi_transform::kdi_transform;
use super::kdi_valley_breaks::{Jitter, ValleyBreakError, ValleyBreakOptions, kdi_valley_breaks};
use super::polyexp_density::{BETAS, COEFFICIENTS, DENSITY_FLOOR, FACTORIALS, bandwidth_scale, polyexp_density};
use crate::slices::recommendations::math::NEGLIGIBLE_NUMBER;

pub(super) fn parsed<Parsed: std::str::FromStr>(line: &str) -> Vec<Parsed>
where
    Parsed::Err: std::fmt::Debug,
{
    line.split_whitespace().map(|part| part.parse().unwrap()).collect()
}

fn numbers(line: &str) -> Vec<f64> {
    parsed(line)
}

fn assert_close(actual: &[f64], expected: &str, case: &str) {
    let expected = numbers(expected);
    assert_eq!(actual.len(), expected.len(), "{case}");
    for (index, (actual, expected)) in actual.iter().zip(expected).enumerate() {
        let difference = (actual - expected).abs();
        assert!(
            difference <= NEGLIGIBLE_NUMBER * expected.abs(),
            "{case} [{index}]: {actual} is not {expected}"
        );
    }
}

#[test]
fn the_gaussian_density_matches_the_old_code() {
    let outlier_line = (0..199)
        .map(|index| (f64::from(index % 7) / 100.0).to_string())
        .chain(["1000".to_owned()])
        .collect::<Vec<_>>()
        .join(" ");
    let probe_indices = [0, 1, 100, 250, 500, 501, 750, 1002, 1003];
    for (case, values, grid_ends, densities, valleys) in [
        (
            "two separated groups of five and six",
            "1 1.1 1.3 1.2 0.9 5 5.2 5.1 4.8 5.5 5.3",
            "0.899 5.501",
            "0.1365377327780086 0.13661955133502465 0.13738020444843052 0.1170292793830237 0.09480804176797906 0.0948743150868177 0.14251269020700935 0.15828934043700002 0.15814128000262423",
            "456",
        ),
        (
            "skewed values with a repeated pair",
            "0.2 0.2 0.4 0.7 1.1 1.6 2.2 2.9 3.7 4.6 5.6 6.7",
            "0.199 6.7010000000000005",
            "0.14306724565022408 0.1433620732081645 0.1626844482357504 0.15556801802916523 0.11135198875898564 0.11120509544387995 0.08353743194338323 0.05243319930712306 0.052278833269584345",
            "",
        ),
        (
            "two hundred values with one far outlier",
            outlier_line.as_str(),
            "-0.001 1000.001",
            "0.016198191852259545 0.016185616156924217 0.00000414304189710084 5.626599933298198e-25 2.299819347387259e-92 1.0061694448414418e-92 8.0100987290447475e-28 0.00008133083519748236 0.00008139803997766493",
            "505",
        ),
    ] {
        let result = gaussian_kde(&numbers(values)).unwrap();
        assert_eq!(result.grid_points.len(), GRID_POINT_COUNT);
        assert_close(
            &[result.grid_points[0], result.grid_points[GRID_POINT_COUNT - 1]],
            grid_ends,
            case,
        );
        assert_close(
            &probe_indices.map(|index| result.density_values[index]),
            densities,
            case,
        );
        let found: Vec<String> = density_valleys(&result.density_values)
            .iter()
            .map(ToString::to_string)
            .collect();
        assert_eq!(found.join(" "), valleys, "{case}");
    }
    for unusable in ["4 4 4", "4", ""] {
        assert!(matches!(gaussian_kde(&numbers(unusable)), Err(UnusableSpread)));
    }
}

#[test]
fn finds_the_valleys_of_hand_written_curves() {
    for (curve, valleys) in [
        ("3 1 2", vec![1]),
        ("5 2 2 2 4", vec![2]),
        ("5 2 2 2 2 4", vec![2]),
        ("4 1 3 1 4", vec![1, 3]),
        ("1 2 3 4", vec![]),
        ("3 1 1 1", vec![]),
        ("1 3 1", vec![]),
    ] {
        assert_eq!(density_valleys(&numbers(curve)), valleys, "{curve}");
    }
}

#[test]
fn the_polyexp_density_matches_the_old_code() {
    for (case, bandwidth, sorted_values, points, densities) in [
        (
            "seven spread values, narrow bandwidth",
            0.9,
            "0.5 1.2 1.2 2.9 3.4 5.1 8.8",
            "0.5 1.2 2 3.4 4 5.1 7 8.8",
            "0.08112868832408889 0.08722071097414487 0.09217447997128582 0.092304582479918 0.08904465116721108 0.0795500928105927 0.05790651378683 0.03668816347030766",
        ),
        (
            "seven spread values, wide bandwidth",
            2.5,
            "0.5 1.2 1.2 2.9 3.4 5.1 8.8",
            "0.5 1.2 2 3.4 4 5.1 7 8.8",
            "0.038341199747413915 0.03876641993789984 0.03914467308591216 0.03954316738021722 0.03958926999176126 0.03941185402724009 0.03806484570687312 0.03542355615262193",
        ),
        ("a single value", 1.0, "3", "3", "0.09999999999999976"),
        (
            "two values far apart, underflowing decay",
            0.01,
            "0 20",
            "0 5 10 15 20",
            "5 9.35145360457975e-208 0 0 5.0014495849609375",
        ),
        ("a point below the first value", 1.0, "1 2 3", "0.5", "1e-300"),
        (
            "twenty evenly spaced values",
            0.8,
            "0 0.37 0.74 1.1099999999999999 1.48 1.85 2.2199999999999998 2.59 2.96 3.33 3.7 4.07 4.4399999999999995 4.81 5.18 5.55 5.92 6.29 6.66 7.03",
            "0 0.87875 1.7575 2.63625 3.515 4.39375 5.2725 6.15125 7.03",
            "0.06957827317483496 0.083246435897605 0.09528073533722264 0.10366238775507847 0.10666266282581027 0.10366238775507663 0.09528073533722603 0.08324643589760816 0.06957827317483378",
        ),
    ] {
        let actual = polyexp_density(&numbers(sorted_values), &numbers(points), bandwidth);
        assert_close(&actual, densities, case);
    }
    assert_close(
        &polyexp_density(&[], &[1.0], 1.0),
        &DENSITY_FLOOR.to_string(),
        "no data",
    );
    assert_close(&FACTORIALS, "1 1 2 6 24 120 720 5040 40320", "factorials");
    assert_close(
        &BETAS,
        "0.1 0.1 0.05 0.016666666666666666 0.004166666666666667",
        "betas",
    );
    assert_close(
        &COEFFICIENTS[4],
        "0.004166666666666667 0.016666666666666666 0.025 0.016666666666666666 0.004166666666666667",
        "coefficients",
    );
    assert!((bandwidth_scale() - 0.267_259_554_950_012_75).abs() < 1e-12);
}

#[test]
fn the_kdi_transform_and_its_inverse_match_the_old_code() {
    let probes = [0.0, 0.05, 0.25, 0.5, 0.75, 0.95, 1.0];
    for (case, values, transformed, inverses) in [
        ("two values", "3 7", "0 1", "3 3.2 4 5 6 6.8 7"),
        (
            "two separated groups of five and six",
            "1 1.1 1.3 1.2 0.9 5 5.2 5.1 4.8 5.5 5.3",
            "0.018458948517982673 0.03691789703596535 0.0738357940719307 0.05537684555394794 0 0.896265600731474 0.9378700907141259 0.9171601209521676 0.8526923106708083 1 0.9585800604760838",
            "0.8999999999999999 1.1708713334960013 2.1710922055439075 3.2724366968800833 4.339423884621842 5.2585703862694935 5.5",
        ),
        (
            "skewed values with a repeated pair",
            "0.2 0.2 0.4 0.7 1.1 1.6 2.2 2.9 3.7 4.6 5.6 6.7",
            "0 0 0.03434397269034721 0.08585993172586812 0.1594533646798689 0.25507877679613006 0.3719982701871167 0.5038568161920102 0.6424335743346734 0.7756030739473384 0.8982735444297936 1",
            "0.20000000000000018 0.4911719063534724 1.5737203007472202 2.878923239011511 4.413248712613549 6.146213505349498 6.700000000000001",
        ),
        (
            "forty values spread over eight units",
            "0 3.4 6.8 2 5.4 0.6 4 7.4 2.6 6 1.2 4.6 8 3.2 6.6 1.8 5.2 0.4 3.8 7.2 2.4 5.8 1 4.4 7.8 3 6.4 1.6 5 0.2 3.6 7 2.2 5.6 0.8 4.2 7.6 2.8 6.2 1.4",
            "0 0.4147059372736572 0.8822475757392012 0.2186442557274696 0.705402999091954 0.05570383435106735 0.5030617749953933 0.9454299294651733 0.29994763430426696 0.7856693973462746 0.12019646172759847 0.5913237051958454 1 0.38553952004314446 0.8593704906134807 0.19283597462770102 0.6774913191074257 0.03627596735210719 0.4735315356145082 0.9253582663197623 0.27227292195298225 0.7595623372985449 0.09772248187790333 0.5620313299519293 0.9825823792671831 0.3566488858459618 0.8356244563015005 0.16778890170851912 0.6491237168940711 0.017749281247041233 0.4440581892024461 0.9042408516836763 0.24514714572345533 0.7327840896830761 0.0761415527389562 0.5325839705663992 0.9644362829202408 0.3280971874115795 0.8110420335706756 0.14356080898426626",
            "0 0.5433389644370756 2.2362151933750507 3.979271102546881 5.727935406579183 7.446403344787833 8",
        ),
    ] {
        let transform = kdi_transform(&numbers(values)).unwrap();
        assert_close(&transform.transformed, transformed, case);
        assert_close(&probes.map(|probe| transform.inverse(probe)), inverses, case);
    }
    let large: Vec<f64> = (0..1200_u32)
        .map(|index| f64::from((index * 389) % 977) / 31.0)
        .collect();
    let transform = kdi_transform(&large).unwrap();
    let sampled = [0, 1, 2, 100, 599, 600, 1198, 1199].map(|index| transform.transformed[index]);
    assert_close(
        &sampled,
        "0 0.3797989065579006 0.8342601566987854 0.8530054523941156 0.49674305029992155 0.9229948306871741 0.9959755920721655 0.3714033528342044",
        "large",
    );
    assert_close(
        &probes.map(|probe| transform.inverse(probe)),
        "0 2.214762981254175 8.940305364363159 15.730793344369367 22.524189185820713 29.262119961540616 31.483870967741936",
        "large inverses",
    );
    assert!(kdi_transform(&[0.0]).is_err());
    assert!(kdi_transform(&[]).is_err());
}

#[test]
fn the_valley_breaks_match_the_old_code() {
    let separated = "1 1.1 1.3 1.2 0.9 5 5.2 5.1 4.8 5.5 5.3";
    let whole = "1 1 2 2 2 3 8 8 9 9 9 10";
    let defaults = ValleyBreakOptions::default();
    let sampled = ValleyBreakOptions {
        maximum_fit_count: std::num::NonZeroU32::new(8).unwrap(),
        seed: 7,
        ..defaults
    };
    for (case, values, options, breaks) in [
        ("separated groups", separated, defaults, "3.0689716747649736"),
        ("constant", "3 3 3 3", defaults, ""),
        ("whole numbers", whole, defaults, "5.331868200400812"),
        (
            "no jitter",
            whole,
            ValleyBreakOptions {
                jitter: Jitter::Never,
                ..defaults
            },
            "5.327906496269911",
        ),
        (
            "another seed",
            whole,
            ValleyBreakOptions { seed: 5, ..defaults },
            "5.263808318314956",
        ),
        (
            "sampled fit",
            "1 1.1 1.3 1.2 0.9 5 5.2 5.1 4.8 5.5 5.3 5.4",
            sampled,
            "2.9356954125246015",
        ),
    ] {
        assert_close(&kdi_valley_breaks(&numbers(values), options).unwrap(), breaks, case);
    }
    assert_eq!(kdi_valley_breaks(&[], defaults), Err(ValleyBreakError::NoValues));
    for not_finite in [[1.0, f64::NAN], [f64::INFINITY, 1.0]] {
        assert_eq!(
            kdi_valley_breaks(&not_finite, defaults),
            Err(ValleyBreakError::ValueNotFinite)
        );
    }
}
