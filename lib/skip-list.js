'use strict';

const MIN_LEVEL = 1;

const assertOptions = (options) => {
  if (options.max === undefined) {
    throw new Error('SkipList: max must be defined');
  }

  if (typeof options.max !== 'number') {
    throw new Error('SkipList: max must be a number');
  }

  if (options.max < MIN_LEVEL) {
    throw new Error('SkipList: max must be greater than or equal to 1');
  }

  if (options.compare === undefined) {
    throw new Error('SkipList: compare must be defined');
  }

  if (typeof options.compare !== 'function') {
    throw new Error('SkipList: compare must be a function');
  }

  if (options.probability !== undefined) {
    if (typeof options.probability !== 'number') {
      throw new Error('SkipList: probability must be a number');
    }

    if (options.probability < 0 || options.probability > 1) {
      throw new Error('SkipList: probability must be between 0 and 1');
    }
  }
};

class SkipListNode {
  constructor(value, level) {
    this.value = value;
    this.level = level;
    this.next = new Array(level).fill(null);
  }
}

class SkipList {
  #size = 0;
  #head;
  #tail;
  #max;
  #probability;
  #compare;

  constructor(options) {
    assertOptions(options);
    const { max, compare, probability } = options;
    this.#max = max;
    this.#probability = probability ?? 0.5;
    this.#compare = compare;
    this.#head = new SkipListNode(null, max);
    this.#tail = this.#head;
  }

  static fromIterator(values, options) {
    const list = new SkipList(options);
    const sorted = Array.from(values).sort(options.compare);
    for (const value of sorted) list.insert(value);
    return list;
  }

  static fromArray(values, options) {
    return SkipList.fromIterator(values, options);
  }

  static range(start, end, step = 1, options) {
    const list = new SkipList(options);
    for (let i = start; i <= end; i += step) list.insert(i);
    return list;
  }

  static merge(lists, options) {
    const merged = new SkipList(options);
    for (const list of lists) {
      for (const value of list) merged.insert(value);
    }
    return merged;
  }

  #generateLevel() {
    let level = MIN_LEVEL;
    while (Math.random() < this.#probability && level < this.#max) level++;
    return level;
  }

  #findPredecessors(value) {
    const predecessors = new Array(this.#max).fill(null);
    let node = this.#head;
    const maxIndex = this.#max - 1;
    for (let i = maxIndex; i >= 0; i--) {
      while (node.next[i] && this.#compare(node.next[i].value, value) < 0) {
        node = node.next[i];
      }
      predecessors[i] = node;
    }
    return predecessors;
  }

  get size() {
    return this.#size;
  }

  get #options() {
    return {
      max: this.#max,
      probability: this.#probability,
      compare: this.#compare,
    };
  }

  insert(value) {
    const predecessors = this.#findPredecessors(value);
    const level = this.#generateLevel();
    const newNode = new SkipListNode(value, level);
    for (let i = 0; i < level; i++) {
      newNode.next[i] = predecessors[i].next[i];
      predecessors[i].next[i] = newNode;
    }
    if (
      this.#tail === this.#head ||
      this.#compare(this.#tail.value, value) < 0
    ) {
      this.#tail = newNode;
    }
    this.#size++;
    return true;
  }

  delete(value) {
    const predecessors = this.#findPredecessors(value);
    const target = predecessors[0].next[0];
    if (!target || target.value !== value) return false;
    for (let i = 0; i < target.level; i++) {
      predecessors[i].next[i] = target.next[i];
    }
    if (this.#tail === target) {
      this.#tail = predecessors[0];
    }
    this.#size--;
    return true;
  }

  distinct() {
    const distinct = new Set(this);
    this.clear();
    for (const value of distinct) this.insert(value);
  }

  toDistinct() {
    const distinct = new Set(this);
    const list = new SkipList(this.#options);
    for (const value of distinct) list.insert(value);
    return list;
  }

  includes(value) {
    const predecessors = this.#findPredecessors(value);
    const target = predecessors[0].next[0];
    return target !== null && target.value === value;
  }

  clear() {
    this.#head = new SkipListNode(null, this.#max);
    this.#tail = this.#head;
    this.#size = 0;
  }

  first() {
    const node = this.#head.next[0];
    return node ? node.value : undefined;
  }

  last() {
    const empty = this.#tail === this.#head;
    return empty ? undefined : this.#tail.value;
  }

  tail(n = 1) {
    if (n < 0) return this.head(Math.abs(n));
    const list = new SkipList(this.#options);
    if (this.#size <= n) return list;
    let node = this.#head.next[0];
    for (let i = 0; i < n; i++) node = node.next[0];
    while (node) {
      list.insert(node.value);
      node = node.next[0];
    }
    return list;
  }

  head(n = 1) {
    if (n < 0) return this.tail(Math.abs(n));
    const list = new SkipList(this.#options);
    if (this.#size <= n) return list;
    const toKeep = this.#size - n;
    let count = 0;
    let node = this.#head.next[0];
    while (count < toKeep) {
      list.insert(node.value);
      node = node.next[0];
      count++;
    }
    return list;
  }

  #dropBottom(n) {
    const toKeep = this.#size - n;
    let node = this.#head.next[0];
    for (let i = 0; i < toKeep; i++) node = node.next[0];
    this.#tail = node;
    const predecessors = this.#findPredecessors(node.value);
    for (let i = 0; i < predecessors.length; i++) {
      predecessors[i].next[i] = null;
    }
    this.#size -= n;
  }

  #dropTop(n) {
    let node = this.#head.next[0];
    for (let i = 0; i < n; i++) node = node.next[0];
    const predecessors = this.#findPredecessors(node.value);
    for (let i = 0; i < this.#max; i++) {
      this.#head.next[i] = predecessors[i].next[i];
    }
    this.#size -= n;
  }

  drop(n = 1) {
    if (n < 0) this.#dropBottom(Math.abs(n));
    else this.#dropTop(n);
  }

  #takeBottom(n) {
    const list = new SkipList(this.#options);
    const toKeep = this.#size - n;
    let node = this.#head.next[0];
    for (let i = 0; i < toKeep; i++) node = node.next[0];
    while (node) {
      list.insert(node.value);
      node = node.next[0];
    }
    return list;
  }

  #takeTop(n) {
    const list = new SkipList(this.#options);
    let node = this.#head.next[0];
    for (let i = 0; i < n; i++) {
      list.insert(node.value);
      node = node.next[0];
    }
    return list;
  }

  take(n = 1) {
    if (n > 0) return this.#takeTop(n);
    else return this.#takeBottom(Math.abs(n));
  }

  [Symbol.iterator]() {
    let node = this.#head.next[0];
    return {
      next() {
        const done = node === null;
        if (done) return { done };
        const value = node.value;
        node = node.next[0];
        return { value, done };
      },
    };
  }
}

module.exports = { SkipList };
