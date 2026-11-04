import { ApiProperty } from '@nestjs/swagger';

export class MeetingResponseDto {
  @ApiProperty({ example: 'a3f9c21b7e' })
  roomId!: string;

  @ApiProperty({ example: 'Weekly planning' })
  title!: string;

  @ApiProperty({ example: '665a1c2f3d4e5f6789012345' })
  hostId!: string;

  @ApiProperty({ example: true })
  isActive!: boolean;

  @ApiProperty({ example: 6 })
  maxParticipants!: number;
}
