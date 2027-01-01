// → ../rooms.js: models and light maps of the office, the health floors and the bath, and the people in the gym.  Fetched by later.js while the city is being built
import office from './office.min.glb'; import officeMap from './tex/office.webp'; import health from './health.min.glb'; import healthMap from './tex/health.webp'; import bath from './bath.min.glb'; import bathMap from './tex/bath.webp'; import gym from './gym.min.bin'; import gymMap from './tex/gym.webp';
(window.__medore ||= {}).rooms = { office, officeMap, health, healthMap, bath, bathMap, gym, gymMap };
