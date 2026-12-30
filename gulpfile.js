var
  gulp = require('gulp'),
  $ = require('gulp-load-plugins')(),
  fancyLog = require('fancy-log'),
  colors = require('ansi-colors'),
  path = require('path'),
  Transform = require('stream').Transform,
  picomatch = require('picomatch')
  ;

var paths = {
  scripts: 'src/',
};

var source = {
  scripts: [
    // modules
    paths.scripts + '**/*.module.js',
    paths.scripts + '**/*.js'
  ],
};

var build = {
  dir: './build',
  src: {
    js: 'src.min.js',
  },
  vendor: {
    js: 'vendor.min.js',
  },
  dist: {
    js: 'dist.min.js',
  }
};

var vendor = {
  source: require('./vendor.json'),
};

gulp.task('scripts', function () {
  return gulp
    .src(source.scripts)
    .pipe(keepGlobOrder(source.scripts))
    .pipe($.concat(build.src.js))
    .pipe($.ngAnnotatePatched())
    .on('error', handleError)
    .pipe($.uglify({
      output: {comments: 'some'}
    }))
    .on('error', handleError)
    .pipe(gulp.dest(build.dir))
    ;
});

// Build the base script to start the application from vendor assets.
// vendor.json lists the libraries' own .min.js builds: re-minifying their
// sources with uglify-js 3 broke ui-router at runtime.
gulp.task('vendor', function () {
  log('Copying base vendor assets..');

  return gulp
    .src(vendor.source)
    .pipe(keepGlobOrder(vendor.source))
    .pipe($.expectFile(vendor.source))
    .pipe($.concat(build.vendor.js))
    .pipe(gulp.dest(build.dir))
    ;
});

gulp.task('merge', function () {
  var files = [
    build.dir +'/'+build.vendor.js,
    build.dir +'/'+build.src.js,
  ];

  return gulp
    .src(files)
    .pipe(keepGlobOrder(files))
    .pipe($.concat(build.dist.js))
    .pipe(gulp.dest('./'))
    ;
});

gulp.task('default', gulp.series([
  'scripts',
  'vendor',
  'merge',
]));

function handleError(err) {
  log(err.toString());
  this.emit('end');
}

// log to console using
function log(msg) {
  fancyLog(colors.blue(msg));
}

/**
 * gulp 5 no longer emits files in the order of the globs passed to gulp.src
 * (gulp 4 did). The bundle relies on that order (*.module.js before the files
 * that use those modules, vendor before app), so re-sort the stream by the
 * first glob each file matches; within a glob, shallow files first, then by
 * path, so builds are reproducible.
 */
function keepGlobOrder(globs) {
  var matchers = globs
    .filter(function (glob) { return glob[0] !== '!'; })
    .map(function (glob) { return picomatch(glob.replace(/^\.\//, ''), {dot: true}); });
  var files = [];

  return new Transform({
    objectMode: true,
    transform: function (file, enc, done) {
      files.push(file);
      done();
    },
    flush: function (done) {
      var stream = this;
      files
        .map(function (file) {
          var relative = path.relative(file.cwd, file.path).split(path.sep).join('/');
          var rank = matchers.findIndex(function (match) { return match(relative); });

          return {
            file: file,
            rank: rank < 0 ? matchers.length : rank,
            depth: relative.split('/').length,
            relative: relative,
          };
        })
        .sort(function (a, b) {
          return a.rank - b.rank || a.depth - b.depth ||
            (a.relative < b.relative ? -1 : a.relative > b.relative ? 1 : 0);
        })
        .forEach(function (item) { stream.push(item.file); });
      done();
    },
  });
}
