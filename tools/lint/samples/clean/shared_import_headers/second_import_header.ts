import {
  first_header_member, second_header_member,
  third_header_member, fourth_header_member, fifth_header_member,
} from './header_members';

export function describe_second_header(): string {
  return [typeof first_header_member, typeof second_header_member, typeof third_header_member, typeof fourth_header_member, typeof fifth_header_member].join(third_header_member);
}
