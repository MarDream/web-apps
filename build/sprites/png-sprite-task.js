'use strict';

const fs = require('node:fs');
const path = require('node:path');
const Handlebars = require('handlebars');
const {PNG} = require('pngjs');

function createTemplateEngine(config) {
  const engine = Handlebars.create();
  const helpers = config.cssHandlebarsHelpers || {};
  Object.entries(helpers).forEach(([name, helper]) => {
    engine.registerHelper(name, helper);
  });
  return engine;
}

function readSpriteInputs(grunt, patterns) {
  return patterns.flatMap(pattern => grunt.file.expand({dot: true}, pattern));
}

function normalizeSpriteName(filePath) {
  return path.parse(filePath).name;
}

function buildSpriteSheet(files) {
  const images = files.map(file => {
    const png = PNG.sync.read(fs.readFileSync(file));
    return {
      file,
      name: normalizeSpriteName(file),
      png
    };
  });

  const width = images.reduce((maxWidth, image) => Math.max(maxWidth, image.png.width), 0);
  const height = images.reduce((totalHeight, image) => totalHeight + image.png.height, 0);
  const sheet = new PNG({width, height});
  let offsetY = 0;

  const sprites = images.map(image => {
    PNG.bitblt(image.png, sheet, 0, 0, image.png.width, image.png.height, 0, offsetY);
    const sprite = {
      name: image.name,
      px: {
        offset_x: '0px',
        offset_y: `${-offsetY}px`
      }
    };
    offsetY += image.png.height;
    return sprite;
  });

  return {
    imageBuffer: PNG.sync.write(sheet),
    sprites
  };
}

function renderStylesheet(config, sprites) {
  const templateSource = fs.readFileSync(config.cssTemplate, 'utf8');
  const template = createTemplateEngine(config).compile(templateSource);
  const escapedImage = path.relative(path.dirname(config.destCss), config.dest).replace(/\\/g, '/');
  return template({
    spritesheet: {
      escaped_image: escapedImage
    },
    sprites
  });
}

function ensureParentDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), {recursive: true});
}

function buildPngSprite(grunt, name, config) {
  const files = readSpriteInputs(grunt, config.src);
  if (files.length === 0) {
    grunt.verbose.writeln(`png_sprite:${name} skipped, no source files matched`);
    return;
  }

  const {imageBuffer, sprites} = buildSpriteSheet(files);
  const stylesheet = renderStylesheet(config, sprites);

  ensureParentDir(config.dest);
  ensureParentDir(config.destCss);
  fs.writeFileSync(config.dest, imageBuffer);
  fs.writeFileSync(config.destCss, stylesheet);
  grunt.log.ok(`png_sprite:${name} generated ${path.basename(config.dest)} and ${path.basename(config.destCss)}`);
}

module.exports = {
  buildPngSprite
};
