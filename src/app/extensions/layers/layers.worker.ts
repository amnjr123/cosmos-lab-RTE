import { simulateLayers, type LayerRequest, type LayerReply } from './layer-transport';

self.addEventListener('message', ({ data }: MessageEvent<LayerRequest>) => {
  let reply: LayerReply;
  try {
    reply = simulateLayers(data);
  } catch (error) {
    reply = { error: error instanceof Error ? error.message : 'Unable to calculate this stack.' };
  }
  self.postMessage(reply);
});
