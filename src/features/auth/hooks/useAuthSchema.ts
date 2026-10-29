import { useState } from 'react';
import { ValidationError } from 'yup';

import { IUseAuthSchema } from '../interfaces/auth.interface';

const useAuthSchema = <T extends object>({ schema, userInfo }: IUseAuthSchema<T>): [() => Promise<boolean>, string[]] => {
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  async function schemaValidation(): Promise<boolean> {
    try {
      await schema.validate(userInfo, { abortEarly: false });
      setValidationErrors([]);
      return true;
    } catch (error) {
      if (error instanceof ValidationError) {
        setValidationErrors(error.errors);
        return false;
      }
      throw error;
    }
  }

  return [schemaValidation, validationErrors];
};

export { useAuthSchema };
