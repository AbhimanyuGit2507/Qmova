import { buildMessage, ValidateBy, ValidationOptions } from 'class-validator';

/**
 * A number, or text that reads as one ("2"; empty text counts as 0), for
 * values the service turns into a number itself.
 */
export const IsNumberLike = (options?: ValidationOptions): PropertyDecorator =>
  ValidateBy(
    {
      name: 'isNumberLike',
      validator: {
        validate: (value: unknown) =>
          (typeof value === 'number' ||
            (typeof value === 'string' && value.length <= 40)) &&
          Number.isFinite(Number(value)),
        defaultMessage: buildMessage(
          (each) => `${each}$property must be a number`,
          options,
        ),
      },
    },
    options,
  );
