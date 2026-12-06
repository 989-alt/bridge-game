// 단계 쪽 09(T09): 입력, 데이터, 흐름, 전령 이동, 카메라, 세계, 인물, 화면 요소, 대화 보이기 시스템을 꽂는다. 본편과 같은 순서다. TDD 2.3절, 2.4절.
import { boot } from '../kernel.js';
import input from '../systems/input.js';
import data from '../systems/data.js';
import flow from '../systems/flow.js';
import player from '../systems/player.js';
import camera from '../systems/camera.js';
import world from '../systems/world.js';
import actors from '../systems/actors.js';
import hud from '../systems/hud.js';
import dialogueView from '../systems/dialogue-view.js';

boot({ systems: [input, data, flow, player, camera, world, actors, hud, dialogueView] });
