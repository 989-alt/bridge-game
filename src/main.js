// 본편 조립(T10): 시스템을 TDD 2.3절의 순서로 전부 꽂는다. 단계 쪽(src/stages)은 읽지 않는다.
import { boot } from './kernel.js';
import input from './systems/input.js';
import data from './systems/data.js';
import flow from './systems/flow.js';
import player from './systems/player.js';
import camera from './systems/camera.js';
import world from './systems/world.js';
import actors from './systems/actors.js';
import hud from './systems/hud.js';
import dialogueView from './systems/dialogue-view.js';

boot({ systems: [input, data, flow, player, camera, world, actors, hud, dialogueView] });
