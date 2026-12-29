// What the game asks of the browser. Every name here is a function in js/host.ts.
#pragma once
#include <stdint.h>
#define FROM_JS(n) __attribute__((import_module("gym"), import_name(#n)))
// words in the console
FROM_JS(log) void js_log(const char *s, int n);
FROM_JS(now) double js_now(void);
FROM_JS(calm) int js_calm(void);
// pictures, by name or drawn
FROM_JS(tex_named) int js_tex_named(const char *s, int n, int linear);
FROM_JS(canvas_new) int js_canvas_new(int w, int h);
FROM_JS(canvas_op) void js_canvas_op(int id, int op, const double *a, int n);
FROM_JS(canvas_text) void js_canvas_text(int id, const char *s, int n, double x, double y, double size, uint32_t rgba);
FROM_JS(canvas_draw) void js_canvas_draw(int id, const char *s, int n, double x, double y, double w, double h);
FROM_JS(canvas_url) int js_canvas_url(int id, char *into, int most);
// the graphics chip
FROM_JS(mesh_set) void js_mesh_set(int id, const void *v, int bytes, const void *i, int count, int stride, int moving);
FROM_JS(mesh_free) void js_mesh_free(int id);
FROM_JS(material_set) void js_material_set(int id, int kind, int flags, const float *v, int n, const int *tex, int t);
FROM_JS(fill) void js_fill(int which, int level, const void *p, int bytes, int w, int h);
FROM_JS(frame) void js_frame(const float *globals, int g, const float *instances, int i, const float *bones, int b, const uint32_t *draws, int d, const int *counts, int c, const float *dots, int p);
// sound
FROM_JS(sound_new) int js_sound_new(const void *d, int n);
FROM_JS(sound_op) double js_sound_op(int id, int op, double v, double w);
// menus
FROM_JS(ui_ops) void js_ui_ops(const char *json, int n);
FROM_JS(ui_width) double js_ui_width(const char *s, int n, const char *font, int f);
FROM_JS(pic_size) int js_pic_size(const char *s, int n, double *out);
FROM_JS(tell) void js_tell(int what, const char *s, int n, double a, double b);
// things kept between visits
FROM_JS(keep_get) int js_keep_get(const char *k, int n, char *into, int most);
FROM_JS(keep_set) void js_keep_set(const char *k, int n, const char *v, int m);
// big files, asked for a while before they're needed: 1 once it's here
FROM_JS(need) int js_need(const char *s, int n);
// where Swift's own tasks go to wait their turn (Host/Queue.swift)
extern void *_Nullable swift_task_enqueueGlobal_hook;
extern void *_Nullable swift_task_enqueueGlobalWithDelay_hook;
extern void *_Nullable swift_task_enqueueMainExecutor_hook;
