// 단계 쪽 02(T02): 입력과 데이터 시스템을 꽂는다. TDD 2.4절.
import { boot } from '../kernel.js';
import input from '../systems/input.js';
import data from '../systems/data.js';

boot({ systems: [input, data] });
