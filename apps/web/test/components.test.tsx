import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Card } from '../src/components/ui/Card';
import { Badge } from '../src/components/ui/Badge';
import { Button } from '../src/components/ui/Button';
import { Section } from '../src/components/ui/Section';

describe('Card', () => {
  it('renders children', () => {
    const { container } = render(<Card>hello</Card>);
    expect(container.textContent).toBe('hello');
  });

  it('applies custom className alongside defaults', () => {
    const { container } = render(<Card className="extra-class">x</Card>);
    const div = container.firstChild as HTMLElement;
    expect(div.className).toContain('rounded-lg');
    expect(div.className).toContain('extra-class');
  });
});

describe('Badge', () => {
  it('renders children with default variant', () => {
    const { container } = render(<Badge>rest</Badge>);
    const span = container.firstChild as HTMLElement;
    expect(span.textContent).toBe('rest');
    expect(span.className).toContain('bg-blue-100');
  });

  it('renders legal variant with the holiday palette', () => {
    const { container } = render(<Badge variant="legal">法定</Badge>);
    const span = container.firstChild as HTMLElement;
    expect(span.textContent).toBe('法定');
    expect(span.className).toContain('bg-holiday-legal/10');
    expect(span.className).toContain('text-holiday-legal');
  });

  it('renders rest variant', () => {
    const { container } = render(<Badge variant="rest">休</Badge>);
    const span = container.firstChild as HTMLElement;
    expect(span.className).toContain('bg-holiday-rest/15');
  });
});

describe('Button', () => {
  it('renders children with primary variant by default', () => {
    const { container } = render(<Button>click me</Button>);
    const btn = container.firstChild as HTMLButtonElement;
    expect(btn.textContent).toBe('click me');
    expect(btn.className).toContain('bg-holiday-legal');
    expect(btn.className).toContain('text-white');
  });

  it('renders secondary variant', () => {
    const { container } = render(<Button variant="secondary">sec</Button>);
    const btn = container.firstChild as HTMLButtonElement;
    expect(btn.className).toContain('bg-gray-100');
  });

  it('forwards extra props (e.g. type)', () => {
    const { container } = render(<Button type="submit">submit</Button>);
    const btn = container.firstChild as HTMLButtonElement;
    expect(btn.type).toBe('submit');
  });
});

describe('Section', () => {
  it('renders title in h2', () => {
    const { container } = render(<Section title="Hello">body</Section>);
    const h2 = container.querySelector('h2');
    expect(h2?.textContent).toBe('Hello');
    expect(container.textContent).toContain('body');
  });

  it('applies custom className', () => {
    const { container } = render(<Section title="t" className="custom-section">c</Section>);
    const section = container.querySelector('section');
    expect(section?.className).toContain('py-8');
    expect(section?.className).toContain('custom-section');
  });
});
