// Run with: node --test
const test = require("node:test"), assert = require("node:assert/strict"), formula = require("../js/formula.js"), plain = (s) => formula(s).replace(/<[^>]*>/g, "");
test("fractions, roots, low and high letters", () => { assert.equal(formula("f_0"), "f<sub>0</sub>"); assert.equal(formula("I^2R"), "I<sup>2</sup>R"); assert.equal(formula("P_{out}"), "P<sub>out</sub>"); assert.match(formula("{a}/{b}"), /class="over"><span>a<\/span>.*<span>b<\/span>/); });
test("one inside another, and nothing lost", () => { assert.equal(plain("f_0 = {1}/{2π√{LC}}"), "f0 = 1 over 2πthe square root of LC"); assert.equal(plain("Q = {1}/{R} √{{L}/{C}}"), "Q = 1 over R the square root of L over C"); });
test("signs that mean something in HTML are written out", () => { assert.equal(formula("f_s > 2"), "f<sub>s</sub> &gt; 2"); });
