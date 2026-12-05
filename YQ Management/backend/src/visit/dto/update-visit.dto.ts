import { PartialType, PickType } from '@nestjs/mapped-types';
import { CreateVisitDto } from './create-visit.dto';

/**
 * Fields staff may edit directly. Ownership (business, customer, location,
 * service, queue) and state are deliberately not editable here: state
 * changes go through the dedicated actions (check-in, start, complete,
 * cancel, no-show, transfer), which enforce the visit lifecycle.
 */
export class UpdateVisitDto extends PartialType(
  PickType(CreateVisitDto, [
    'priority',
    'notes',
    'tags',
    'scheduledTime',
    'assignedStaffId',
    'assignedResourceId',
    'accompanyingGuests',
  ] as const),
) {}
