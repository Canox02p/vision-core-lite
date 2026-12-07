/**
 * Ejecuta tareas asíncronas una tras otra (en este proceso). Sirve para que dos
 * solicitudes públicas no ganen a la vez el último horario libre. El diseño
 * asume UNA instancia del backend (ver README · Despliegue); con varias haría
 * falta un candado compartido (p. ej. en la base de datos).
 */
export class SerialQueue {
    private tail: Promise<unknown> = Promise.resolve();

    run<T>(task: () => Promise<T>): Promise<T> {
        const result = this.tail.then(task, task);
        // La cola sigue aunque una tarea falle; el error lo recibe quien la pidió.
        this.tail = result.catch(() => undefined);
        return result;
    }
}
