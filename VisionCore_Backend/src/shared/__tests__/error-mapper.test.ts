/*
 * Pruebas de src/shared/http/error-mapper.ts. Fijan el contrato de error que
 * consume el frontend: { status: 'error', error, code, errors?, details? }.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    BusinessRuleError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ServiceUnavailableError,
    ValidationError,
    type DomainError,
} from '../domain/errors';
import { mapDomainError } from '../http/error-mapper';

describe('mapDomainError', () => {
    const cases: Array<[DomainError, number]> = [
        [new ValidationError('Datos inválidos'), 400],
        [new ForbiddenError('Sin permiso'), 403],
        [new NotFoundError('Cita no encontrada', 'APPOINTMENT_NOT_FOUND'), 404],
        [new ConflictError('Traslape', 'APPOINTMENT_PRACTITIONER_BUSY'), 409],
        [new BusinessRuleError('Regla', 'APPOINTMENT_IN_PAST'), 422],
        [new ServiceUnavailableError('ERP caído'), 503],
    ];

    for (const [err, status] of cases) {
        it(`${err.name} → ${status} con su code`, () => {
            const mapped = mapDomainError(err);
            assert.ok(mapped);
            assert.equal(mapped.status, status);
            assert.deepEqual(mapped.body, { status: 'error', error: err.message, code: err.code });
        });
    }

    it('usa códigos por defecto estables', () => {
        assert.equal(mapDomainError(new ValidationError('x'))?.body.code, 'VALIDATION_ERROR');
        assert.equal(mapDomainError(new NotFoundError('x'))?.body.code, 'NOT_FOUND');
        assert.equal(mapDomainError(new ServiceUnavailableError('x'))?.body.code, 'SERVICE_UNAVAILABLE');
    });

    it('expone details.errors como errors: string[] y el resto como details', () => {
        const err = new ValidationError('El paciente es obligatorio', 'VALIDATION_ERROR', {
            errors: ['El paciente es obligatorio', 42],
            field: 'patientId',
        });
        assert.deepEqual(mapDomainError(err)?.body, {
            status: 'error',
            error: 'El paciente es obligatorio',
            code: 'VALIDATION_ERROR',
            errors: ['El paciente es obligatorio', '42'],
            details: { field: 'patientId' },
        });
    });

    it('ignora errors si no es un arreglo', () => {
        const body = mapDomainError(new ValidationError('x', 'VALIDATION_ERROR', { errors: 'no-arreglo' }))?.body;
        assert.equal(body?.errors, undefined);
    });

    it('devuelve null para lo que no es DomainError (lo maneja el errorHandler genérico)', () => {
        assert.equal(mapDomainError(new Error('boom')), null);
        assert.equal(mapDomainError({ code: 'P2002' }), null);
        assert.equal(mapDomainError(undefined), null);
    });
});
