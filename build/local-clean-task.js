'use strict';

const fs = require('node:fs');
const path = require('node:path');

function toArray(value) {
  if (Array.isArray(value)) {
    return value.flatMap(toArray);
  }
  if (value === undefined || value === null) {
    return [];
  }
  return [value];
}

function isGlobPattern(pattern) {
  return /[*?[\]{}()!+@]/.test(pattern);
}

function extractPatterns(data) {
  if (typeof data === 'string' || Array.isArray(data)) {
    return toArray(data);
  }
  if (!data || typeof data !== 'object') {
    return [];
  }
  if (data.src) {
    return toArray(data.src);
  }
  if (data.files) {
    return toArray(data.files).flatMap(extractPatterns);
  }
  return [];
}

function resolveTargets(grunt, patterns) {
  const expanded = new Set();
  const globPatterns = patterns.filter(pattern => typeof pattern === 'string' && isGlobPattern(pattern));
  if (globPatterns.length > 0) {
    grunt.file.expand({dot: true}, globPatterns).forEach(match => expanded.add(match));
  }
  patterns.forEach(pattern => {
    if (typeof pattern !== 'string' || pattern.startsWith('!') || isGlobPattern(pattern)) {
      return;
    }
    expanded.add(pattern);
  });
  return Array.from(expanded)
    .map(target => path.resolve(target))
    .filter(target => target && target !== path.parse(target).root)
    .sort((left, right) => right.length - left.length);
}

function ensureSafeTarget(grunt, target, force) {
  const workspaceRoot = path.resolve(process.cwd());
  if (force || target.startsWith(workspaceRoot + path.sep)) {
    return;
  }
  grunt.fail.warn(`Refusing to delete path outside workspace without force=true: ${target}`);
}

function registerCleanTask(grunt) {
  grunt.registerMultiTask('clean', 'Local replacement for grunt-contrib-clean', function () {
    const options = this.options({force: false});
    const targets = resolveTargets(grunt, extractPatterns(this.data));
    targets.forEach(target => {
      ensureSafeTarget(grunt, target, options.force);
      fs.rmSync(target, {recursive: true, force: true});
    });
    grunt.verbose.writeln(`clean:${this.target} removed ${targets.length} target(s)`);
  });
}

module.exports = {
  registerCleanTask
};
