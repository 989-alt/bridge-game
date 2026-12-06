// 단계 쪽 05(T05): 입력, 데이터, 전령 이동, 세계, 인물 시스템을 꽂는다. 전령이 actors 보다 앞이라 같은 스텝의 자리를 인물이 읽는다. TDD 2.4절.
import { boot } from '../kernel.js';
import input from '../systems/input.js';
import data from '../systems/data.js';
import player from '../systems/player.js';
import world from '../systems/world.js';
import actors from '../systems/actors.js';

boot({ systems: [input, data, player, world, actors] });
