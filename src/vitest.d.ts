import '@testing-library/jest-dom';
import { JSDOM } from 'jsdom';

declare global {
  namespace Vi {
    interface Assertion<T = any> extends jest.Matchers<void, T> {}
  }
}

export {};