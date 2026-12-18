import Toybox.Application;
import Toybox.Background;
import Toybox.Lang;
import Toybox.System;
import Toybox.Time;
import Toybox.WatchUi;

(:background)
class WeekRingApp extends Application.AppBase {
    private var _view;

    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() {
        Application.Storage.deleteValue("ticks");     // left over from the version with ticks
        schedulePlanCheck();
        _view = new WeekRingView();
        return [_view];
    }

    function getServiceDelegate() {
        return [new PlanFetcher()];
    }

    // Runs after a background check of the files on GitHub.
    function onBackgroundData(data) {
        schedulePlanCheck();
        if (_view != null) {
            _view.planChanged();
        }
        WatchUi.requestUpdate();
    }

    // Every 5 minutes until the plan has arrived, then every half hour.
    private function schedulePlanCheck() {
        if (Config.PLAN_URL.length() == 0) {
            Background.deleteTemporalEvent();
            return;
        }
        var minutes = 30;
        if (Application.Storage.getValue("plan") == null) {
            minutes = 5;
        }
        Background.registerForTemporalEvent(new Time.Duration(minutes * 60));
    }
}
