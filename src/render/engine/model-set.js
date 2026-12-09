// A model that is not built yet. It builds once, also when two ids share it.
class Pending {
  constructor(make) {
    this.make = make;
    this.done = false;
    this.model = undefined;
  }

  build() {
    if (!this.done) {
      this.model = this.make();
      this.done = true;
      this.make = null;
    }
    return this.model;
  }
}

// The model registry. It builds each model the first time something asks for it, so a page load
// does not build ~1,000 models that it does not show. It knows every id from the start: has(), size
// and keys() build nothing. get(), values(), entries() and for...of build what they give.
export class ModelSet extends Map {
  // Register a model that make() builds on first use.
  later(id, make) {
    return super.set(id, new Pending(make));
  }

  // Register `id` as the same model as `from` (one build, one object), as m.set(id, m.get(from)) did.
  same(id, from) {
    return super.set(id, super.get(from));
  }

  // Replace the model of `id` with change(model), also built on first use.
  derive(id, change) {
    const was = super.get(id);
    return this.later(id, () => change(was instanceof Pending ? was.build() : was));
  }

  // True when the model of `id` is built.
  built(id) {
    return super.has(id) && !(super.get(id) instanceof Pending);
  }

  get(id) {
    const v = super.get(id);
    if (!(v instanceof Pending)) return v;
    const model = v.build();
    super.set(id, model);
    return model;
  }

  *values() {
    for (const id of super.keys()) yield this.get(id);
  }

  *entries() {
    for (const id of super.keys()) yield [id, this.get(id)];
  }

  [Symbol.iterator]() {
    return this.entries();
  }

  forEach(fn, self) {
    for (const [id, model] of this.entries()) fn.call(self, model, id, this);
  }
}
