#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <stdio.h>
#include <errno.h>
#include <stdlib.h>

/* A whole number in [lo, hi], or exit 2: X11 coordinates and sizes are 16-bit. */
static int num(const char *v, double lo, double hi) {
  char *end;
  errno = 0;
  double n = strtod(v, &end);
  if (errno || end == v || *end || !(n >= lo && n <= hi)) {
    fprintf(stderr, "xgrab: '%s' is not a number from %g to %g\n", v, lo, hi);
    exit(2);
  }
  return (int)n;
}

int main(int argc, char **argv) {
  if (argc != 5) { fprintf(stderr, "usage: xgrab X Y W H\n"); return 2; }
  int x = num(argv[1], -32768, 32767), y = num(argv[2], -32768, 32767);
  int w = num(argv[3], 1, 32767), h = num(argv[4], 1, 32767);
  Display *d = XOpenDisplay(NULL);
  if (!d) { fprintf(stderr, "xgrab: cannot open display\n"); return 1; }
  XImage *im = XGetImage(d, DefaultRootWindow(d), x, y, w, h, AllPlanes, ZPixmap);
  if (!im) { fprintf(stderr, "xgrab: GetImage failed\n"); return 1; }
  unsigned char *out = malloc((size_t)w * h * 3), *p = out;
  if (!out) { fprintf(stderr, "xgrab: out of memory\n"); return 1; }
  for (int j = 0; j < h; j++)
    for (int i = 0; i < w; i++) {
      unsigned long px = XGetPixel(im, i, j);
      *p++ = (px >> 16) & 0xff, *p++ = (px >> 8) & 0xff, *p++ = px & 0xff;
    }
  fwrite(out, 1, (size_t)w * h * 3, stdout);
  free(out);
  XDestroyImage(im);
  XCloseDisplay(d);
  return 0;
}
