package com.groupd.roborally;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class RoboRallyApplication {

	public static void main(String[] args) {
		SpringApplication.run(RoboRallyApplication.class, args);
	}
}