/* Shared Worker factory. All tasks remain in the current browser. */
(function (global) {
  'use strict';
  global.ToolWorkers = Object.freeze({
    create(path, options) {
      return new Worker(new URL(path, document.baseURI), options || undefined);
    }
  });
})(window);
