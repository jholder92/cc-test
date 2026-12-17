import Toybox.Application;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// Not installed on the watch. Checks that the watch software can read both files from GitHub.
class FetchTest extends Application.AppBase {
    function initialize() { AppBase.initialize(); }
    function getInitialView() { return [new WatchUi.View()]; }
    function onStart(state) { get("manchester-plan.json", method(:onPlan)); }
    private function get(name, callback) {
        Communications.makeWebRequest("https://jholder92.github.io/cc-test/" + name, null,
            { :method => Communications.HTTP_REQUEST_METHOD_GET, :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON }, callback);
    }
    function onPlan(code as Number, data as Dictionary or String or Null) as Void {
        System.println("PLAN code " + code + " dictionary " + (data instanceof Dictionary));
        get("Date_yes.JSON", method(:onTicks));
    }
    function onTicks(code as Number, data) as Void {
        System.println("TICKS code " + code + " array " + (data instanceof Array) + " " + data);
    }
}
