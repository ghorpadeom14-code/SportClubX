import { ToastService } from './toast';

describe('ToastService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('keeps persistent notifications when resumed and delays timed ones while paused', () => {
    const toast = new ToastService();
    const persistent = toast.show('Saved', 'success', 0);
    const timed = toast.show('Preview', 'info', 200);
    toast.pause(timed);
    toast.resume(persistent);

    vi.advanceTimersByTime(5000);
    expect(toast.items().map(item => item.id)).toEqual([persistent, timed]);
    toast.resume(timed, 200);
    vi.advanceTimersByTime(200);
    expect(toast.items().map(item => item.id)).toEqual([persistent]);
  });

  it('cancels timers for older notifications when the region reaches its limit', () => {
    const toast = new ToastService();
    const first = toast.show('First');
    const second = toast.show('Second');
    const third = toast.show('Third');
    const fourth = toast.show('Fourth');

    toast.resume(first);
    expect(toast.items().map(item => item.id)).toEqual([second, third, fourth]);
    expect(vi.getTimerCount()).toBe(3);
  });
});
