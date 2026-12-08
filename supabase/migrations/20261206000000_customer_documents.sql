-- New enum values must commit before subsequent migrations can use them.
alter type document_type add value if not exists 'passport';
alter type document_status add value if not exists 'expired';
