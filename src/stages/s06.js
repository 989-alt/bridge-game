// 단계 쪽 06(T06): 입력, 데이터, 전령 이동, 카메라, 세계, 인물 시스템을 꽂는다. 카메라는 전령 뒤·세계 앞이라 이 스텝의 초점으로 그린다. TDD 2.4절.
import { boot } from '../kernel.js';
import input from '../systems/input.js';
import data from '../systems/data.js';
import player from '../systems/player.js';
import camera from '../systems/camera.js';
import world from '../systems/world.js';
import actors from '../systems/actors.js';

boot({ systems: [input, data, player, camera, world, actors] });
