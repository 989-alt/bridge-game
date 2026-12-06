// 단계 쪽 04(T04): 입력, 데이터, 세계, 인물(15명·동작·옷자락) 시스템을 꽂는다. TDD 2.4절.
import { boot } from '../kernel.js';
import input from '../systems/input.js';
import data from '../systems/data.js';
import world from '../systems/world.js';
import actors from '../systems/actors.js';

boot({ systems: [input, data, world, actors] });
