// 단계 쪽 03(T03): 입력, 데이터, 세계(배경 조각·빛·눈과 불) 시스템을 꽂는다. TDD 2.4절.
import { boot } from '../kernel.js';
import input from '../systems/input.js';
import data from '../systems/data.js';
import world from '../systems/world.js';

boot({ systems: [input, data, world] });
