// 단계 쪽 01(T01): 입력 시스템만 꽂는다. TDD 2.4절.
import { boot } from '../kernel.js';
import input from '../systems/input.js';

boot({ systems: [input] });
