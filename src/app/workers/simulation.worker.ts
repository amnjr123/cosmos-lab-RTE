import { runSimulation } from '../physics/simulation';
import type { SimulationRequest } from '../physics/types';

self.addEventListener('message', ({ data }: MessageEvent<SimulationRequest>) => {
  self.postMessage(runSimulation(data));
});
