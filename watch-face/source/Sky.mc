import Toybox.Lang;
import Toybox.Math;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.Weather;

// Temperature and rain, from the forecast the watch already keeps.
module Sky {

    function temperature() {
        var now = Weather.getCurrentConditions();
        if (now != null) {
            var degrees = now.temperature;
            if (degrees != null) {
                return Math.round(degrees).toNumber().format("%d") + "°";
            }
        }
        return "--°";
    }

    // "NOW", the hour it is due ("3PM"), "DRY", or null if there is no forecast.
    function rain() {
        var now = Weather.getCurrentConditions();
        if (now != null && isWet(now.condition)) {
            return "NOW";
        }
        var hours = Weather.getHourlyForecast();
        if (hours == null) {
            return null;
        }
        var thisMoment = Time.now().value();
        var known = false;
        for (var i = 0; i < hours.size(); i++) {
            var time = hours[i].forecastTime;
            var chance = hours[i].precipitationChance;
            if (time != null && chance != null && time.value() > thisMoment - 3600) {
                known = true;
                if (chance >= Config.RAIN_PERCENT) {
                    return hourText(time);
                }
            }
        }
        return known ? "DRY" : null;
    }

    function hourText(time) {
        var hour = Gregorian.info(time, Time.FORMAT_SHORT).hour;
        var half = hour < 12 ? "AM" : "PM";
        hour = hour % 12;
        if (hour == 0) {
            hour = 12;
        }
        return hour.format("%d") + half;
    }

    function isWet(condition) {
        var wet = [
            Weather.CONDITION_RAIN, Weather.CONDITION_LIGHT_RAIN, Weather.CONDITION_HEAVY_RAIN,
            Weather.CONDITION_DRIZZLE, Weather.CONDITION_SHOWERS, Weather.CONDITION_LIGHT_SHOWERS,
            Weather.CONDITION_HEAVY_SHOWERS, Weather.CONDITION_SCATTERED_SHOWERS,
            Weather.CONDITION_THUNDERSTORMS, Weather.CONDITION_SCATTERED_THUNDERSTORMS,
            Weather.CONDITION_UNKNOWN_PRECIPITATION, Weather.CONDITION_HAIL,
            Weather.CONDITION_SNOW, Weather.CONDITION_LIGHT_SNOW, Weather.CONDITION_HEAVY_SNOW,
            Weather.CONDITION_WINTRY_MIX, Weather.CONDITION_RAIN_SNOW, Weather.CONDITION_LIGHT_RAIN_SNOW,
            Weather.CONDITION_HEAVY_RAIN_SNOW, Weather.CONDITION_FREEZING_RAIN, Weather.CONDITION_SLEET
        ];
        return wet.indexOf(condition) >= 0;
    }
}
