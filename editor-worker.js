/* The processing implementation is shared with the file:// fallback. */
self.window = self;
importScripts('gifenc.js', 'vendor/omggif.js', 'editor-core.js');
self.onmessage = async ({data: request}) => {
  try {
    const result = await GifEditorProcessor.run(request, progress => self.postMessage({progress}));
    self.postMessage(result);
  } catch (error) {
    self.postMessage({error: error.message});
  }
};
