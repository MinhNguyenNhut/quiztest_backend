import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '../schemas/user.schema';

export class UserResponseDto {
  @ApiProperty({ example: '665a1c2f3d4e5f6789012345' })
  id!: string;

  @ApiPropertyOptional({ example: 'Alex' })
  name?: string;

  @ApiProperty({ example: 'alex@example.com' })
  email!: string;

  @ApiProperty({ enum: UserRole })
  role!: UserRole;
}
