import type { RmProfile } from '@/types/user'

/** The signed-in RM. Fictional: this data is public on GitHub Pages. */
export const CURRENT_USER: RmProfile = {
  id: 'rm-001',
  name: 'Riya Kapoor',
  designation: 'Senior Relationship Manager',
  // Admin so every module, including User Management, is visible in the demo.
  role: 'admin',
  email: 'riya.kapoor@billions.example',
  mobile: '9820012345',
  employeeId: 'BLN-RM-0142',
  arn: 'ARN-284519',
  euin: 'E284519',
  branch: 'Mumbai, Lower Parel',
  reportingManager: 'Arjun Malhotra',
  joinedOn: '2023-04-12',
}
