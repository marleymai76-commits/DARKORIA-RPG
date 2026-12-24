import { describe, expect, it } from 'vitest';
import { clampJoystickOrigin } from '../components/VirtualJoystick';

// Zona do joystick num celular em retrato: metade da largura, 54% da altura.
const zone = { width: 195, height: 456 };

describe('clampJoystickOrigin', () => {
  it('puxa o centro para dentro quando o toque encosta na borda esquerda', () => {
    const origin = clampJoystickOrigin({ x: 8, y: 370 }, zone, 1);
    // Raio 50 + margem 12 = centro a pelo menos 62px da borda: anel inteiro visível.
    expect(origin.x).toBe(62);
    expect(origin.y).toBe(370);
  });

  it('respeita a escala máxima dos botões (1.25)', () => {
    const origin = clampJoystickOrigin({ x: 0, y: 456 }, zone, 1.25);
    expect(origin.x).toBe(74.5);
    expect(origin.y).toBe(456 - 74.5);
  });

  it('não mexe numa origem já confortável para o polegar', () => {
    expect(clampJoystickOrigin({ x: 80, y: 370 }, zone, 1)).toEqual({ x: 80, y: 370 });
  });

  it('centraliza em zona menor que o anel em vez de inverter o clamp', () => {
    expect(clampJoystickOrigin({ x: 0, y: 0 }, { width: 100, height: 100 }, 1)).toEqual({
      x: 50,
      y: 50,
    });
  });
});
