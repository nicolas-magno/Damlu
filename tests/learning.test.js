import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateConcept} from '../dist/learning.js';

test('avalia representação e limite da cota',()=>{
  assert.equal(evaluateConcept('cota','Uma parte do fundo, mas não garante lucro.','pt').score,100);
  assert.equal(evaluateConcept('cota','A cota garante lucro certo.','pt').status,'review');
  assert.equal(evaluateConcept('cota','não sei','pt').status,'insufficient');
});

test('identifica risco e diversificação sem promessa',()=>{
  assert.equal(evaluateConcept('risk','O ativo e o câmbio podem cair; diversificar reduz concentração, mas não garante lucro.','pt').status,'understood');
  assert.equal(evaluateConcept('risk','Diversificar garante que nunca perderei.','pt').status,'review');
});

test('avalia inglês com os mesmos limites',()=>{
  assert.equal(evaluateConcept('cota','A share is part of a fund but it does not guarantee a return.','en').status,'understood');
});

import { quizBank, quizProgress } from '../dist/learning.js';

test('domínio exige dois acertos distintos em cada conceito', () => {
  const answers = {};
  for (const [id, questions] of Object.entries(quizBank)) {
    assert.equal(questions.length, 2);
    for (const q of questions) {
      assert.equal(q.options.pt.length, 4);
      assert.equal(q.options.en.length, 4);
    }
    answers[id] = [questions[0].correct];
  }
  assert.deepEqual(quizProgress(answers), { quizScore: 5, mastered: 0, quizCompleted: false });
  for (const [id, questions] of Object.entries(quizBank)) answers[id][1] = questions[1].correct;
  assert.deepEqual(quizProgress(answers), { quizScore: 10, mastered: 5, quizCompleted: true });
});

import { projectDiversification } from '../dist/learning.js';

test('projeção desconta inflação e alterna câmbio por dez anos', () => {
  assert.deepEqual(projectDiversification(100, 0), { real: 100, dollar: 100, mixed: 100 });
  const result = projectDiversification();
  assert.ok(Math.abs(result.real - 1000 / 1.06 ** 10) < 1e-8);
  assert.ok(Math.abs(result.dollar - result.real * 1.03 ** 10 * (1.15 * .85) ** 5) < 1e-8);
  assert.ok(Math.abs(result.mixed - (result.real + result.dollar) / 2) < 1e-8);
  assert.throws(() => projectDiversification(-1), RangeError);
});
