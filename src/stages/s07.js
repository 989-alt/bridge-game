// 단계 쪽 07(T07): 입력, 데이터, 흐름, 전령 이동, 카메라, 세계, 인물 시스템을 꽂는다. 흐름은 전령 앞이라 이 스텝의 잠금과 시작 키 걸쇠가 전령에게 먹는다. TDD 2.4절.
import { boot } from '../kernel.js';
import input from '../systems/input.js';
import data from '../systems/data.js';
import flow from '../systems/flow.js';
import player from '../systems/player.js';
import camera from '../systems/camera.js';
import world from '../systems/world.js';
import actors from '../systems/actors.js';

boot({ systems: [input, data, flow, player, camera, world, actors] });
