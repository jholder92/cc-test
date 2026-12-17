import Toybox.Lang;

// The settings you are most likely to change.
(:background)
module Config {
    // Web address of your plan file on GitHub.
    // If it has never loaded, or this is "", the plan built into the watch face is used.
    const PLAN_URL = "https://jholder92.github.io/cc-test/manchester-plan.json";

    // Web address of the list of ticked days: [{"date": "2026-12-17", "yes": true}, ...]
    const TICKS_URL = "https://jholder92.github.io/cc-test/Date_yes.JSON";

    // An hour counts as rainy from this chance of rain upwards (percent).
    const RAIN_PERCENT = 50;

    // A day counts as done once you have run this share of its distance.
    const DONE_SHARE = 0.8;

    // Below this battery level the date is replaced by a red battery warning (percent).
    const LOW_BATTERY = 15;
}
