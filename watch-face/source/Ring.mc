import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

// Draws the week around the rim. Angles are clockwise degrees from 12 o'clock.
module Ring {
    const CENTRE = 130;
    const GAP = 2.5;
    const TEXT_RADIUS = 117;

    function draw(dc, week, today) {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        if (dc has :setAntiAlias) {
            dc.setAntiAlias(true);
        }
        // The watch's own curved lettering; the drawn letters are only a fallback.
        var font = null;
        if (Graphics has :getVectorFont) {
            font = Graphics.getVectorFont({:face => ["RobotoCondensedBold", "RobotoCondensed", "RobotoCondensedRegular", "RobotoBold", "RobotoRegular"], :size => 17});
        }
        var glyphs = null;
        if (font == null) {
            glyphs = WatchUi.loadResource(Rez.JsonData.Glyphs);
        }

        // Each run is sized by its distance; rest days get a small fixed slice.
        var total = 0.0;
        for (var i = 0; i < 7; i++) {
            total += week[i].km;
        }
        var sizes = [];
        var sum = 0.0;
        for (var i = 0; i < 7; i++) {
            var size = week[i].km;
            if (size < total * 0.05) {
                size = total * 0.05;
            }
            if (total == 0) {
                size = 1.0;
            }
            sizes.add(size);
            sum += size;
        }
        var perUnit = (360.0 - 7 * GAP) / sum;

        var angle = GAP / 2;
        for (var i = 0; i < 7; i++) {
            var end = angle + sizes[i] * perUnit;
            drawDay(dc, font, glyphs, week[i], i, today, angle, end);
            angle = end + GAP;
        }
    }

    function drawDay(dc, font, glyphs, day, index, today, from, to) {
        var colour = day.colour();
        var ink = Graphics.COLOR_BLACK;
        var text = day.letter;
        var isToday = index == today;

        if (day.isRun()) {
            text = day.letter + " " + Plan.distanceText(day.km);
        } else {
            colour = 0x555555;
            ink = Graphics.COLOR_WHITE;
        }

        if (isToday) {
            // Today is thicker, and solid whether or not it is done.
            segment(dc, from, to, 100, 128, colour);
        } else if (!day.isRun() || day.isDone()) {
            segment(dc, from, to, 107, 127, colour);
        } else {
            // Hollow: still to run. A past day that was missed goes grey.
            if (index < today) {
                colour = 0x555555;
                ink = 0xAAAAAA;
            } else {
                ink = colour;
            }
            segment(dc, from, to, 107, 127, colour);
            segment(dc, from + 1.2, to - 1.2, 109.5, 124.5, Graphics.COLOR_BLACK);
            colour = Graphics.COLOR_BLACK;
        }
        if (font != null) {
            curved(dc, font, text, (from + to) / 2, ink, day.ticked);
        } else {
            label(dc, glyphs, text, 18.0, (from + to) / 2, 117.0, ink, colour, day.ticked);
        }
    }

    // A slice of the ring, as one polygon (Garmin allows 64 points).
    function segment(dc, from, to, inner, outer, colour) {
        var steps = ((to - from) / 5).toNumber() + 2;
        if (steps > 31) {
            steps = 31;
        }
        var points = new [steps * 2];
        for (var i = 0; i < steps; i++) {
            var a = Math.toRadians(from + (to - from) * i / (steps - 1));
            var s = Math.sin(a);
            var c = Math.cos(a);
            points[i] = [CENTRE + outer * s, CENTRE - outer * c];
            points[steps * 2 - 1 - i] = [CENTRE + inner * s, CENTRE - inner * c];
        }
        dc.setColor(colour, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon(points);
    }

    // Every day faces outwards, like the numbers on a dial. A tick follows the label.
    function curved(dc, font, text, angle, ink, tick) {
        var degrees = 180 / Math.PI / TEXT_RADIUS;      // degrees of ring per pixel
        var width = dc.getTextWidthInPixels(text, font);
        if (tick) {
            angle -= 9 * degrees;
        }
        var turn = 90 - angle;
        if (turn < 0) {
            turn += 360;
        }
        dc.setColor(ink, Graphics.COLOR_TRANSPARENT);
        dc.drawRadialText(CENTRE, CENTRE, font, text, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER,
            turn, TEXT_RADIUS, Graphics.RADIAL_TEXT_DIRECTION_CLOCKWISE);

        if (tick) {
            var a = Math.toRadians(angle + (width / 2 + 13) * degrees);
            dc.setPenWidth(3);
            stroke(dc, a, -5, -1, -2, 3);
            stroke(dc, a, -2, 3, 5, -5);
            dc.setPenWidth(1);
        }
    }

    // A line near the ring's lettering: x runs along the ring, y towards the centre.
    function stroke(dc, a, x1, y1, x2, y2) {
        var s = Math.sin(a);
        var c = Math.cos(a);
        dc.drawLine(
            CENTRE + (TEXT_RADIUS - y1) * s + x1 * c, CENTRE - (TEXT_RADIUS - y1) * c + x1 * s,
            CENTRE + (TEXT_RADIUS - y2) * s + x2 * c, CENTRE - (TEXT_RADIUS - y2) * c + x2 * s
        );
    }

    // Fallback: lettering drawn as shapes and turned to follow the ring.
    function label(dc, glyphs, text, size, angle, radius, ink, paper, tick) {
        var a = Math.toRadians(angle);
        var x = CENTRE + radius * Math.sin(a);
        var y = CENTRE - radius * Math.cos(a);
        var cos = Math.cos(a);
        var sin = Math.sin(a);

        var chars = text.toCharArray();
        var width = 0.0;
        for (var i = 0; i < chars.size(); i++) {
            width += advance(glyphs, chars[i], size);
        }
        var pen = -width / 2;
        if (tick) {
            // The label and its tick are centred together.
            pen -= 8;
            var t = pen + width + 4;
            polygon(dc, [t, 0, t + 2.2, -2.2, t + 4.4, 0.9, t + 9.6, -6.6, t + 12, -4.8, t + 4.8, 5.6], 1.0, 0, 0, x, y, cos, sin, ink);
        }
        var base = size * 0.335;
        for (var i = 0; i < chars.size(); i++) {
            var glyph = glyphs[chars[i].toString()];
            if (glyph != null) {
                var shapes = glyph["p"];
                for (var j = 0; j < shapes.size(); j++) {
                    // The first number says whether this is a letter shape or a hole in one.
                    var colour = shapes[j][0] == 1 ? ink : paper;
                    polygon(dc, shapes[j].slice(1, null), size / 1000.0, pen, base, x, y, cos, sin, colour);
                }
            }
            pen += advance(glyphs, chars[i], size);
        }
    }

    function advance(glyphs, letter, size) {
        var glyph = glyphs[letter.toString()];
        if (glyph == null) {
            return size * 0.16;
        }
        return glyph["w"] * size / 1000.0;
    }

    // flat is x, y, x, y... Letter outlines count y upwards, so they are flipped here.
    function polygon(dc, flat, scale, dx, dy, x, y, cos, sin, colour) {
        var flip = scale == 1.0 ? 1 : -1;
        var count = flat.size() / 2;
        var points = new [count];
        for (var i = 0; i < count; i++) {
            var px = dx + flat[i * 2] * scale;
            var py = dy + flat[i * 2 + 1] * scale * flip;
            points[i] = [x + px * cos - py * sin, y + px * sin + py * cos];
        }
        dc.setColor(colour, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon(points);
    }
}
